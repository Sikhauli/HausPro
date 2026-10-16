export function newCorrelationId() {
  return `haus-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
