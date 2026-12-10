let nextHintSet = 0;

// Each render owns its descriptions, its one delay and a hoverable popup in the dialog's window.
export function bindSettingHints(form) {
  const document = form.ownerDocument;
  const view = document.defaultView;
  const content = form.closest(".window-content") ?? form;
  const controller = new view.AbortController();
  const {signal} = controller;
  const id = `ktx2-setting-${++nextHintSet}`;
  const tooltip = document.createElement("div");
  tooltip.className = "ktx2-setting-tooltip";
  tooltip.setAttribute("role", "tooltip");
  const presetSpace = document.createElement("div");
  let hovered, focused, active, timer;

  function position() {
    if (!tooltip.isConnected) return;
    const rect = active.row.getBoundingClientRect();
    const {width, height} = tooltip.getBoundingClientRect();
    if (active.control.name === "preset") {
      // Overlay the file preview when it fits. Otherwise the row makes room below the select.
      const previewTop = Math.max(0, content.getBoundingClientRect().top, form.getBoundingClientRect().top);
      tooltip.style.position = rect.top - height >= previewTop ? "absolute" : "static";
      return;
    }
    const above = rect.top >= height && view.innerHeight - rect.bottom < height;
    tooltip.style.top = `${above ? rect.top - height : rect.bottom}px`;
    tooltip.style.left = `${Math.max(0, Math.min(rect.left, view.innerWidth - width))}px`;
  }

  function select(target) {
    if (target?.control.disabled && !target.reason?.textContent) target = undefined;
    if (active === target) return;
    view.clearTimeout(timer);
    // Keep controls under the pointer stationary through the move, press and release.
    if (tooltip.isConnected && tooltip.style.position === "static") {
      presetSpace.style.height = `${tooltip.offsetHeight}px`;
      tooltip.replaceWith(presetSpace);
    } else {
      tooltip.remove();
    }
    active = target;
    if (!target) return;
    timer = view.setTimeout(() => {
      if (!target.row.isConnected) return;
      tooltip.textContent = target.description;
      if (target.control.name === "preset") {
        tooltip.removeAttribute("popover");
        tooltip.style.cssText = "position: absolute; bottom: 100%; left: 0; width: 100%;";
        presetSpace.remove();
        target.row.append(tooltip);
      } else {
        tooltip.popover = "manual";
        tooltip.removeAttribute("style");
        target.row.append(tooltip);
        tooltip.showPopover();
      }
      position();
    }, 1000);
  }

  const settings = Array.from(form.querySelectorAll("[data-setting]"), row => {
    const name = row.dataset.setting;
    if (name === "preset") row.style.position = "relative";
    const control = form.elements[name];
    const label = row.querySelector(`[data-label="${name}"]`);
    const hint = row.querySelector(`[data-label="${name}Hint"]`);
    const reason = row.querySelector("[data-reason]");
    label.id = `${id}-${name}-label`;
    hint.id = `${id}-${name}-hint`;
    control.setAttribute("aria-labelledby", label.id);
    if (reason) reason.id = `${id}-${name}-reason`;
    const setting = {row, control, hint, reason, label};
    row.addEventListener("pointerenter", () => {
      hovered = setting;
      if (!control.disabled || setting.reason?.textContent) select(setting);
    }, {signal});
    row.addEventListener("pointerleave", () => {
      if (hovered !== setting) return;
      hovered = undefined;
      if (active === setting) select(focused);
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

  // DialogV2 closes on bubbling Escape. A pointer-only hint may have focus outside the dialog.
  document.addEventListener("keydown", event => {
    if (!active || event.key !== "Escape") return;
    const dialog = event.target.closest?.("dialog");
    if (dialog && !dialog.contains(form)) return;
    event.preventDefault();
    event.stopPropagation();
    hovered = focused = undefined;
    select(undefined);
    presetSpace.remove();
  }, {capture: true, signal});
  form.addEventListener("pointerleave", () => {
    presetSpace.remove();
  }, {signal});
  view.addEventListener("resize", position, {signal});
  document.addEventListener("scroll", position, {capture: true, signal});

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
        } else if (tooltip.isConnected) {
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
    presetSpace.remove();
  }
  return {update, destroy};
}
