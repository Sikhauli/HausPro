const listeners = new Set();

export function onSessionExpired(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitSessionExpired() {
  for (const listener of [...listeners]) {
    try { listener(); } catch { /* One subscriber must not block the others. */ }
  }
}
