/**
 * Pure settings model shared by the browser and the Node test suite.
 *
 * Keeping the defaults and the migration here means SaveManager stays a thin
 * storage adapter and old saves can be upgraded deterministically.
 */

export const SETTINGS_VERSION = 4;

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

export const DEFAULT_SETTINGS = Object.freeze({
  version: SETTINGS_VERSION,
  lang: 'es',
  master: 0.7,
  music: 0.45,
  sfx: 0.8,
  ambience: 0.55,
  ui: 0.7,
  muted: false,
  sensitivity: 1,
  sensitivityX: 1,
  sensitivityY: 1,
  invertY: false,
  lookMode: 'lock',
  subtitles: true,
  grain: true,
  reducedMotion: false,
  quality: 'medium',
  fov: 68
});

/**
 * Normalizes any historical settings object into the current shape.
 * It is idempotent and never throws, so corrupt localStorage cannot brick boot.
 */
export function normalizeSettings(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const legacySensitivity = clampNumber(source.sensitivity, 0.2, 2.2, 1);
  return {
    version: SETTINGS_VERSION,
    lang: source.lang === 'en' ? 'en' : 'es',
    master: clampNumber(source.master, 0, 1, DEFAULT_SETTINGS.master),
    music: clampNumber(source.music, 0, 1, DEFAULT_SETTINGS.music),
    sfx: clampNumber(source.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
    ambience: clampNumber(source.ambience, 0, 1, DEFAULT_SETTINGS.ambience),
    ui: clampNumber(source.ui, 0, 1, DEFAULT_SETTINGS.ui),
    muted: Boolean(source.muted),
    sensitivity: legacySensitivity,
    sensitivityX: clampNumber(source.sensitivityX, 0.2, 2.2, legacySensitivity),
    sensitivityY: clampNumber(source.sensitivityY, 0.2, 2.2, legacySensitivity),
    invertY: Boolean(source.invertY),
    lookMode: source.lookMode === 'drag' ? 'drag' : 'lock',
    subtitles: source.subtitles !== false,
    grain: source.grain !== false,
    reducedMotion: Boolean(source.reducedMotion),
    quality: ['low', 'medium', 'high'].includes(source.quality) ? source.quality : 'medium',
    fov: clampNumber(source.fov, 55, 85, DEFAULT_SETTINGS.fov)
  };
}
