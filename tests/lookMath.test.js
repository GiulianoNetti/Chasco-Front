import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOOK_BASE,
  PITCH_LIMIT,
  applyLookDelta,
  resolveLookSettings
} from '../src/world/lookMath.js';

test('look settings fall back to the legacy sensitivity', () => {
  const resolved = resolveLookSettings({ sensitivity: 1.4 });
  assert.equal(resolved.sensitivityX, 1.4);
  assert.equal(resolved.sensitivityY, 1.4);
  assert.equal(resolved.invertY, false);
});

test('horizontal and vertical sensitivity are independent', () => {
  const yawOnly = applyLookDelta(0, 0, 100, 0, { sensitivityX: 1, sensitivityY: 3 });
  const pitchOnly = applyLookDelta(0, 0, 0, 100, { sensitivityX: 1, sensitivityY: 3 });
  assert.ok(Math.abs(yawOnly.yaw) > 0);
  assert.equal(yawOnly.pitch, 0);
  assert.ok(Math.abs(pitchOnly.pitch) > 0);
  assert.equal(pitchOnly.yaw, 0);
  assert.ok(Math.abs(pitchOnly.pitch) > Math.abs(yawOnly.yaw));
});

test('mouse movement maps to the expected direction', () => {
  const right = applyLookDelta(0, 0, 100, 0, { sensitivityX: 1 });
  const down = applyLookDelta(0, 0, 0, 100, { sensitivityY: 1 });
  assert.ok(right.yaw < 0);
  assert.ok(down.pitch < 0);
  assert.equal(LOOK_BASE, 0.0022);
});

test('invert Y flips only the pitch axis', () => {
  const normal = applyLookDelta(0.5, 0.2, 40, 60, { sensitivityY: 1 });
  const inverted = applyLookDelta(0.5, 0.2, 40, 60, { sensitivityY: 1, invertY: true });
  assert.equal(normal.yaw, inverted.yaw);
  assert.ok(inverted.pitch > normal.pitch);
});

test('pitch stays inside the clamp', () => {
  let pitch = 0;
  for (let i = 0; i < 50; i += 1) {
    pitch = applyLookDelta(0, pitch, 0, -10000, { sensitivityY: 2.2 }).pitch;
  }
  assert.equal(pitch, PITCH_LIMIT);
  for (let i = 0; i < 50; i += 1) {
    pitch = applyLookDelta(0, pitch, 0, 10000, { sensitivityY: 2.2 }).pitch;
  }
  assert.equal(pitch, -PITCH_LIMIT);
});

test('gain scales the same delta without changing direction', () => {
  const base = applyLookDelta(0, 0, 50, 50, { sensitivityX: 1, sensitivityY: 1 }, 1);
  const boosted = applyLookDelta(0, 0, 50, 50, { sensitivityX: 1, sensitivityY: 1 }, 1.5);
  assert.ok(Math.abs(boosted.yaw) > Math.abs(base.yaw));
  assert.ok(Math.abs(boosted.pitch) > Math.abs(base.pitch));
});
