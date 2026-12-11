export function editableField(field, form) {
  return field?.isConnected && form?.isConnected && field.form === form
    && field.ownerDocument.defaultView?.closed === false && field.editable !== false
    && !field.matches(":disabled, [disabled], [readonly]") && !field.input?.disabled && !field.input?.readOnly;
}

// Each activation observes its own starting value, including intermediate edits
// which have been reverted by the time the storage receipt arrives.
export function guardField(field, form, ownsField) {
  const value = field.value;
  const user = game.user;
  const userId = user.id;
  const listeners = new AbortController();
  let changed = false;
  function observe() {
    if (field.value !== value) changed = true;
  }
  for (const event of ["input", "change"]) field.addEventListener(event, observe, {signal: listeners.signal});

  function status() {
    if (listeners.signal.aborted || !game.ready || !user.isGM || game.user !== user || user.id !== userId
      || !editableField(field, form) || !ownsField()) return "unavailable";
    return changed || field.value !== value ? "changed" : "available";
  }
  return {
    status,
    dispose: () => listeners.abort(),
    async apply(write) {
      const current = status();
      listeners.abort();
      if (current !== "available") return {status: current};
      await write();
      return {status: "applied"};
    }
  };
}
