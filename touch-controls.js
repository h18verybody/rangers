(function attachPredelTouchControls(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PREDEL_TOUCH = api;
})(typeof window !== 'undefined' ? window : globalThis, function createPredelTouchControls() {
  'use strict';

  /**
   * Convert a finger offset into a circular, dead-zone-corrected stick vector.
   * x/y are normalized to [-1, 1], and the handle never exceeds the usable ring.
   */
  function normalizeTouchVector(dx, dy, radius, deadZone = 0.16) {
    const r = Number(radius);
    const x = Number(dx);
    const y = Number(dy);
    if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) {
      return { x: 0, y: 0, magnitude: 0 };
    }
    const length = Math.hypot(x, y);
    if (!length) return { x: 0, y: 0, magnitude: 0 };
    const rawMagnitude = Math.min(1, length / r);
    const dead = Math.max(0, Math.min(0.9, Number(deadZone) || 0));
    if (rawMagnitude <= dead) return { x: 0, y: 0, magnitude: 0 };
    const magnitude = (rawMagnitude - dead) / (1 - dead);
    return {
      x: (x / length) * magnitude,
      y: (y / length) * magnitude,
      magnitude
    };
  }

  /**
   * Mobile flight stick axes intentionally match the keyboard model:
   * up = thrust, down = reverse 180° maneuver, x = turn left/right.
   */
  function toFlightInput(x, y, threshold = 0.28) {
    const tx = Number.isFinite(Number(x)) ? Math.max(-1, Math.min(1, Number(x))) : 0;
    const ty = Number.isFinite(Number(y)) ? Math.max(-1, Math.min(1, Number(y))) : 0;
    const t = Math.max(0, Math.min(0.95, Number(threshold) || 0));
    return {
      up: ty < -t,
      down: ty > t,
      turnLeft: tx < -t,
      turnRight: tx > t
    };
  }

  return { normalizeTouchVector, toFlightInput };
});
