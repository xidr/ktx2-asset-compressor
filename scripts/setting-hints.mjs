let nextHintSet = 0;

// Within the popup's horizontal span, choose the closest gap that shows the most text.
function verticalPlacement(row, height, blocked, viewportHeight) {
  let bottom = 0;
  let best = {top: 0, height: 0, distance: Infinity};
  for (const box of [...blocked, {top: viewportHeight, bottom: viewportHeight}]) {
    const space = Math.min(height, box.top - bottom);
    if (space > 0) {
      const centered = (row.top + row.bottom - space) / 2;
      const top = Math.max(bottom, Math.min(centered, box.top - space));
      const distance = Math.max(0, top - row.bottom, row.top - top - space);
      if (space > best.height || (space === best.height && distance < best.distance)) {
        best = {top, height: space, distance};
      }
    }
    bottom = Math.max(bottom, box.bottom);
  }
  return best;
}

// Each render owns its descriptions, its one delay and a hoverable popup in the dialog's window.
export function bindSettingHints(form) {
  const document = form.ownerDocument;
  const view = document.defaultView;
  const controller = new view.AbortController();
  const {signal} = controller;
  const id = `ktx2-setting-${++nextHintSet}`;
  const tooltip = document.createElement("div");
  tooltip.className = "ktx2-setting-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.popover = "manual";
  tooltip.tabIndex = -1; // A scrollable hint stays outside the settings tab order.
  let hovered, focused, active, visible, timer, gap;

  function position() {
    if (!visible) return;
    const rect = visible.row.getBoundingClientRect();
    const viewport = document.compatMode === "BackCompat" ? document.body : document.documentElement;
    const {clientWidth, clientHeight} = viewport;
    tooltip.style.maxHeight = "";
    const {width, height} = tooltip.getBoundingClientRect();
    gap = undefined;

    const dialog = form.closest("dialog") ?? form;
    const blocked = [...dialog.querySelectorAll(".window-header, [data-setting], button, select, input, a[href]")]
      .flatMap(el => [...el.getClientRects()])
      .filter(box => box.width && box.height && box.bottom > 0 && box.top < clientHeight)
      .sort((a, b) => a.top - b.top);
    const style = view.getComputedStyle(tooltip);
    const readableHeight = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.lineHeight);

    // Prefer a side touching the row, then the row's column. Other gaps can open
    // wherever a control ends or the popup's far edge meets the next control.
    const left = Math.max(0, Math.min(rect.left, clientWidth - width));
    const columns = [rect.right, rect.left - width, left, 0, clientWidth - width,
      ...blocked.flatMap(box => [box.right, box.left - width])];
    const overlapsControl = box => blocked.some(control => control.right > box.left && control.left < box.right
      && control.bottom > box.top && control.top < box.bottom);
    for (const x of new Set(columns)) {
      if (x < 0 || x + width > clientWidth) continue;
      const obstacles = blocked.filter(box => box.right > x && box.left < x + width);
      const space = verticalPlacement(rect, height, obstacles, clientHeight);
      if (space.height < readableHeight) continue;
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${space.top}px`;
      tooltip.style.maxHeight = `${space.height}px`;
      const box = tooltip.getBoundingClientRect();
      if (box.bottom > clientHeight || overlapsControl(box)) continue;

      tooltip.removeAttribute("data-pass-through");
      // Allow diagonal pointer travel when the viewport clips the centered position.
      const centerY = box.top + box.height / 2;
      if (centerY < rect.top || centerY > rect.bottom || box.left > rect.right || box.right < rect.left) {
        gap = {
          top: Math.min(rect.top, centerY), bottom: Math.max(rect.bottom, centerY),
          left: Math.min(rect.left, box.left), right: Math.max(rect.right, box.right)
        };
      }
      return;
    }

    // No gap fits a line. Keep the text visible and let an underlying control take the click.
    tooltip.style.maxHeight = "";
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(0, Math.min((rect.top + rect.bottom - height) / 2, clientHeight - height))}px`;
    tooltip.toggleAttribute("data-pass-through", overlapsControl(tooltip.getBoundingClientRect()));
  }

  function hide() {
    visible = gap = undefined;
    tooltip.remove();
  }

  // While crossing a gap, retain the readable hint until the next setting's own
  // delay expires. No invisible hit area sits between the pointer and the controls.
  function pointerTarget(event) {
    const crossing = gap && event.clientX >= gap.left && event.clientX <= gap.right
      && event.clientY >= gap.top && event.clientY <= gap.bottom;
    select(hovered ?? focused, crossing);
  }

  function select(target, crossing = false) {
    if (target?.control.disabled && !target.reason?.textContent) target = undefined;
    if (!crossing && visible !== target) hide();
    if (target && active === target) return;
    view.clearTimeout(timer);
    active = target;
    if (target === visible) return;
    if (!target) {
      // A slow pointer can keep crossing empty space as long as it keeps moving.
      timer = view.setTimeout(hide, 250);
      return;
    }
    timer = view.setTimeout(() => {
      if (!target.row.isConnected) return;
      hide();
      visible = target;
      tooltip.textContent = target.description;
      target.row.append(tooltip);
      tooltip.showPopover();
      position();
    }, 1000);
  }

  const settings = Array.from(form.querySelectorAll("[data-setting]"), row => {
    const name = row.dataset.setting;
    const control = form.elements[name];
    const label = row.querySelector(`[data-label="${name}"]`);
    const hint = row.querySelector(`[data-label="${name}Hint"]`);
    const reason = row.querySelector("[data-reason]");
    label.id = `${id}-${name}-label`;
    hint.id = `${id}-${name}-hint`;
    control.setAttribute("aria-labelledby", label.id);
    if (reason) reason.id = `${id}-${name}-reason`;
    const setting = {row, control, hint, reason, label};
    row.addEventListener("pointerenter", event => {
      hovered = setting;
      if (!control.disabled || setting.reason?.textContent) pointerTarget(event);
    }, {signal});
    row.addEventListener("pointerleave", event => {
      if (hovered !== setting) return;
      hovered = event.relatedTarget === tooltip ? visible : undefined;
      if (active === setting || visible === setting) pointerTarget(event);
    }, {signal});
    row.addEventListener("focusin", () => {
      focused = setting;
      select(setting);
    }, {signal});
    row.addEventListener("focusout", () => {
      if (focused !== setting) return;
      focused = undefined;
      if (active === setting) select(hovered);
    }, {signal});
    if (row.contains(document.activeElement)) focused = setting;
    return setting;
  });

  // Keep the current control or proxy focused through a click on the hint.
  // Wheel and touch scrolling retain their native defaults.
  tooltip.addEventListener("mousedown", event => {
    if (event.button === 0) event.preventDefault();
  }, {signal});

  // DialogV2 closes on bubbling Escape. A pointer-only hint may have focus outside the dialog.
  document.addEventListener("keydown", event => {
    if ((!active && !visible) || event.key !== "Escape") return;
    const dialog = event.target.closest?.("dialog");
    if (dialog && !dialog.contains(form)) return;
    event.preventDefault();
    event.stopPropagation();
    hovered = focused = undefined;
    select(undefined);
  }, {capture: true, signal});
  document.addEventListener("pointermove", event => {
    if (gap && visible !== active) pointerTarget(event);
  }, {signal});
  view.addEventListener("resize", position, {signal});
  document.addEventListener("scroll", event => {
    if (event.target !== tooltip) position();
  }, {capture: true, signal});

  function update(presetReason) {
    for (const setting of settings) {
      const {row, control, hint, reason, label} = setting;
      if (control.name === "preset" && setting.reasonText !== presetReason) {
        if (reason.textContent !== presetReason) reason.textContent = presetReason;
        reason.hidden = !presetReason;
        const etc1s = control.querySelector('option[value="etc1s"]');
        if (etc1s && presetReason) etc1s.setAttribute("aria-describedby", reason.id);
      }
      const disabled = control.disabled;
      const reasonText = reason?.textContent || "";
      if (setting.disabled === disabled && setting.reasonText === reasonText) continue;
      setting.disabled = disabled;
      setting.reasonText = reasonText;
      const proxy = disabled && Boolean(reasonText);
      const descriptions = proxy ? [reason] : reasonText ? [hint, reason] : [hint];
      const ids = descriptions.map(el => el.id).join(" ");
      control.setAttribute("aria-describedby", ids);
      setting.description = descriptions.map(el => el.textContent).join(" ");
      if (proxy) {
        row.tabIndex = 0;
        row.setAttribute("role", "group");
        row.setAttribute("aria-labelledby", label.id);
        row.setAttribute("aria-describedby", ids);
      } else {
        for (const attr of ["tabindex", "role", "aria-labelledby", "aria-describedby"]) row.removeAttribute(attr);
      }
      if (active === setting) {
        if (disabled && !proxy) {
          select(hovered === setting ? focused : hovered);
        } else if (visible === setting) {
          tooltip.textContent = setting.description;
          position();
        }
      } else if (!active && (hovered === setting || focused === setting)) {
        select(setting);
      }
    }
  }
  function destroy() {
    controller.abort();
    select(undefined);
  }
  return {update, destroy};
}
