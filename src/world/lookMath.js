import { clamp } from '../core/utils.js';

/** Radians of rotation per pixel of raw mouse movement at 1.0 sensitivity. */
export const LOOK_BASE = 0.0022;
export const PITCH_LIMIT = 1.35;

/**
 * Converts a settings snapshot into the values used by the look pipeline.
 * Kept pure so horizontal/vertical sensitivity and Y inversion can be tested.
 */
export function resolveLookSettings(settings = {}) {
  const legacy = Number(settings.sensitivity);
  const fallback = Number.isFinite(legacy) ? legacy : 1;
  const read = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  return {
    sensitivityX: clamp(read(settings.sensitivityX), 0.2, 2.2),
    sensitivityY: clamp(read(settings.sensitivityY), 0.2, 2.2),
    invertY: Boolean(settings.invertY)
  };
}

/**
 * Applies a mouse delta to yaw/pitch. `gain` lets the accessible drag mode use
 * a slightly larger multiplier without duplicating the math.
 */
export function applyLookDelta(yaw, pitch, deltaX, deltaY, settings = {}, gain = 1) {
  const look = resolveLookSettings(settings);
  const invert = look.invertY ? -1 : 1;
  const nextYaw = yaw - Number(deltaX || 0) * LOOK_BASE * look.sensitivityX * gain;
  const nextPitch = clamp(
    pitch - Number(deltaY || 0) * LOOK_BASE * look.sensitivityY * invert * gain,
    -PITCH_LIMIT,
    PITCH_LIMIT
  );
  return { yaw: nextYaw, pitch: nextPitch };
}
