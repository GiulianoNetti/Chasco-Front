import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQueue,
  dayEventIndex,
  generateTraveler,
  pick,
  randomInt,
  travelerUid
} from '../src/game/TravelerGenerator.js';
import { evaluateTraveler, maxTestAge, requiresPermit } from '../src/game/RuleEngine.js';
import { ORIGINS } from '../src/data/worldData.js';
import { SPECIAL_TRAVELERS } from '../src/data/story.js';
import { seeded } from './helpers.js';

const originById = new Map(ORIGINS.map((o) => [o.id, o]));

function makeState(day) {
  return { day, storyFlags: { specialSeen: [] } };
}

test('pick and randomInt stay inside their ranges', () => {
  const rng = seeded(7);
  for (let i = 0; i < 100; i++) {
    const value = randomInt(3, 9, rng);
    assert.ok(value >= 3 && value <= 9);
    assert.ok(Number.isInteger(value));
  }
  const arr = ['a', 'b', 'c'];
  for (let i = 0; i < 50; i++) assert.ok(arr.includes(pick(arr, rng)));
});

test('traveller ids are unique', () => {
  const ids = new Set();
  for (let i = 0; i < 200; i++) ids.add(travelerUid());
  assert.equal(ids.size, 200);
});

test('generated travellers are coherent', () => {
  const rng = seeded(42);
  for (const day of [1, 3, 5, 7]) {
    for (let i = 0; i < 40; i++) {
      const t = generateTraveler(day, rng);
      assert.ok(t.name.length > 3);
      assert.ok(t.age >= 18 && t.age <= 77);
      assert.ok(Number(t.dni) >= 10000000);
      assert.equal(t.testDays >= 0 && t.testDays <= maxTestAge(day) + 4, true);
      assert.equal(t.originRisk, originById.get(t.originId)?.risk ?? 0);
      if (requiresPermit(t.motive, day) && t.permit !== 'general') {
        assert.equal(t.permit, 'special');
      }
      if (t.symptoms) {
        assert.ok(t.symptomType);
        assert.ok(Number(t.temp) > 36.9);
      }
    }
  }
});

test('forced plans produce the intended verdicts', () => {
  const rng = seeded(99);
  for (let i = 0; i < 60; i++) {
    assert.equal(evaluateTraveler(generateTraveler(3, rng, 'clean'), 3).action, 'allow');
    assert.equal(evaluateTraveler(generateTraveler(5, rng, 'reject'), 5).action, 'deny');
    assert.equal(evaluateTraveler(generateTraveler(3, rng, 'quarantine'), 3).action, 'quarantine');
  }
});

test('queues have the daily size, unique ids and both outcomes', () => {
  const rng = seeded(2024);
  for (const day of [1, 2, 4, 7]) {
    const queue = buildQueue(makeState(day), rng);
    assert.equal(queue.length, Math.min(10, 4 + day));
    assert.equal(new Set(queue.map((t) => t.id)).size, queue.length);
    const verdicts = queue.map((t) => evaluateTraveler(t, day).action);
    assert.ok(verdicts.includes('allow'), `day ${day} needs an allowable file`);
    assert.ok(verdicts.some((a) => a !== 'allow'), `day ${day} needs a violation`);
    for (const t of queue) {
      assert.ok(originById.has(t.originId));
      assert.ok(t.appearance && typeof t.appearance.face === 'string');
    }
  }
});

test('the same seed produces the same queue', () => {
  const a = buildQueue(makeState(3), seeded(555));
  const b = buildQueue(makeState(3), seeded(555));
  assert.deepEqual(a.map((t) => t.name), b.map((t) => t.name));
  assert.deepEqual(a.map((t) => t.dni), b.map((t) => t.dni));
});

test('special travellers appear once their day arrives', () => {
  const rng = seeded(11);
  let seenSpecial = false;
  for (let attempt = 0; attempt < 30 && !seenSpecial; attempt++) {
    const queue = buildQueue(makeState(7), rng);
    seenSpecial = queue.some((t) => t.specialId);
  }
  assert.equal(seenSpecial, true);
});

test('seen special travellers never return in later queues', () => {
  const rng = seeded(77);
  const seen = SPECIAL_TRAVELERS.map((s) => s.id);
  const state = { day: 7, storyFlags: { specialSeen: seen } };
  for (let attempt = 0; attempt < 60; attempt++) {
    const queue = buildQueue(state, rng);
    assert.equal(queue.some((t) => t.specialId), false);
  }
});

test('special travellers keep their dialogue key for the HUD', () => {
  const rng = seeded(404);
  let special = null;
  for (let attempt = 0; attempt < 80 && !special; attempt++) {
    const queue = buildQueue(makeState(7), rng);
    special = queue.find((t) => t.specialId) || null;
  }
  assert.ok(special);
  assert.equal(special.specialLine, `special.${special.specialId}`);
  assert.equal(special.specialLineShown, undefined);
});

test('event slot respects queue bounds', () => {
  const rng = seeded(3);
  for (let i = 0; i < 100; i++) {
    const index = dayEventIndex(5, rng);
    assert.ok(index === -1 || (index >= 1 && index <= 3));
  }
});
