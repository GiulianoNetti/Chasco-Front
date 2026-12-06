import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, SETTINGS_VERSION, normalizeSettings } from '../src/core/settings.js';

test('default settings expose camera, audio and quality fields', () => {
  assert.equal(DEFAULT_SETTINGS.version, SETTINGS_VERSION);
  assert.equal(DEFAULT_SETTINGS.lookMode, 'lock');
  assert.equal(DEFAULT_SETTINGS.sensitivityX, 1);
  assert.equal(DEFAULT_SETTINGS.sensitivityY, 1);
  assert.equal(DEFAULT_SETTINGS.invertY, false);
  assert.equal(DEFAULT_SETTINGS.fov, 68);
  assert.equal(DEFAULT_SETTINGS.quality, 'medium');
});

test('legacy single sensitivity migrates to both axes', () => {
  const migrated = normalizeSettings({ sensitivity: 1.6 });
  assert.equal(migrated.sensitivity, 1.6);
  assert.equal(migrated.sensitivityX, 1.6);
  assert.equal(migrated.sensitivityY, 1.6);
});

test('explicit axis values win over the legacy value', () => {
  const migrated = normalizeSettings({ sensitivity: 1.6, sensitivityX: 0.7, sensitivityY: 2 });
  assert.equal(migrated.sensitivityX, 0.7);
  assert.equal(migrated.sensitivityY, 2);
});

test('invalid settings are clamped instead of throwing', () => {
  const migrated = normalizeSettings({
    master: 5,
    music: -2,
    sensitivityX: 'nope',
    sensitivityY: Infinity,
    quality: 'ultra',
    lookMode: 'orbit',
    lang: 'fr',
    fov: 400
  });
  assert.equal(migrated.master, 1);
  assert.equal(migrated.music, 0);
  assert.equal(migrated.sensitivityX, 1);
  assert.equal(migrated.sensitivityY, 1);
  assert.equal(migrated.quality, 'medium');
  assert.equal(migrated.lookMode, 'lock');
  assert.equal(migrated.lang, 'es');
  assert.equal(migrated.fov, 85);
});

test('normalization is idempotent', () => {
  const once = normalizeSettings({ sensitivity: 0.8, invertY: true, quality: 'high', fov: 74 });
  const twice = normalizeSettings(once);
  assert.deepEqual(twice, once);
});

test('unreadable payloads fall back to defaults', () => {
  for (const value of [null, undefined, 'string', 42, []]) {
    const result = normalizeSettings(value);
    assert.equal(result.version, SETTINGS_VERSION);
    assert.equal(result.master, DEFAULT_SETTINGS.master);
  }
});

test('a real pre-camera settings payload upgrades without losing audio', () => {
  // Shape exported from the browser before the camera/settings phase.
  const legacy = {
    lang: 'es',
    master: 0.7,
    music: 0.45,
    sfx: 0.8,
    muted: false,
    sensitivity: 1,
    subtitles: true,
    grain: true,
    reducedMotion: false
  };
  const migrated = normalizeSettings(legacy);
  assert.equal(migrated.version, SETTINGS_VERSION);
  assert.equal(migrated.lang, 'es');
  assert.equal(migrated.master, 0.7);
  assert.equal(migrated.music, 0.45);
  assert.equal(migrated.sfx, 0.8);
  assert.equal(migrated.grain, true);
  assert.equal(migrated.reducedMotion, false);
  assert.equal(migrated.sensitivityX, 1);
  assert.equal(migrated.sensitivityY, 1);
  assert.equal(migrated.ambience, DEFAULT_SETTINGS.ambience);
  assert.equal(migrated.ui, DEFAULT_SETTINGS.ui);
  assert.equal(migrated.quality, 'medium');
  assert.equal(migrated.lookMode, 'lock');
});
