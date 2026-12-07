import test from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_VERSION, migrateState } from '../src/core/saveMigration.js';

function legacySave() {
  return {
    version: 3,
    day: 1,
    phase: 'work',
    money: 40,
    debt: 300,
    timmyHealth: 100,
    timmyMood: 82,
    indicators: { infections: 5, economy: 75, trust: 67, medical: 80, quarantine: 60 },
    queue: [
      { id: 't_1', name: 'Nicolás Suárez', destinationId: 'technicalSchool', motive: 'legal' },
      { id: 't_2', name: 'Milagros Bustos', destinationId: 'market', motive: 'trade' },
      { id: 't_3', name: 'Agustina Suárez', destinationId: 'gandara', motive: 'moving' }
    ],
    travelerIndex: 0,
    currentEvent: 'political',
    storyFlags: { usedEvents: ['political'], docsHintShown: true },
    dayStats: { processed: 0, allowed: 0, denied: 0, quarantined: 0 },
    soldItems: []
  };
}

test('legacy destination ids migrate to the current world ids', () => {
  const migrated = migrateState(legacySave());
  assert.equal(migrated.queue[0].destinationId, 'trainingCenter');
  assert.equal(migrated.queue[1].destinationId, 'market');
  assert.equal(migrated.queue[2].destinationId, 'gandara');
});

test('migration preserves campaign economy, Timmy and indicators', () => {
  const before = legacySave();
  const migrated = migrateState(before);
  assert.equal(migrated.money, before.money);
  assert.equal(migrated.debt, before.debt);
  assert.equal(migrated.timmyHealth, before.timmyHealth);
  assert.equal(migrated.timmyMood, before.timmyMood);
  assert.deepEqual(migrated.indicators, before.indicators);
  assert.equal(migrated.currentEvent, before.currentEvent);
  assert.deepEqual(migrated.storyFlags, before.storyFlags);
  assert.equal(migrated.travelerIndex, before.travelerIndex);
  assert.equal(migrated.queue.length, before.queue.length);
});

test('migration does not mutate the parsed input', () => {
  const before = legacySave();
  const queueRef = before.queue;
  migrateState(before);
  assert.equal(before.queue[0].destinationId, 'technicalSchool');
  assert.equal(before.queue, queueRef);
});

test('migration stamps the current save version and is idempotent', () => {
  const once = migrateState(legacySave());
  const twice = migrateState(once);
  assert.equal(once.version, SAVE_VERSION);
  assert.deepEqual(twice, once);
});

test('migration tolerates partial or malformed states', () => {
  assert.equal(migrateState(null), null);
  assert.equal(migrateState(undefined), undefined);
  const partial = migrateState({ money: 10 });
  assert.equal(partial.money, 10);
  assert.equal(partial.version, SAVE_VERSION);
  const oddQueue = migrateState({ queue: [null, 7, { id: 'x' }] });
  assert.deepEqual(oddQueue.queue, [null, 7, { id: 'x' }]);
});

test('legacy saves gain empty report snapshots without losing pending ones', () => {
  const legacy = migrateState(legacySave());
  assert.equal(legacy.lastDayReport, null);
  assert.equal(legacy.lastNightReport, null);
  const dayReport = { day: 2, net: 53 };
  const nightReport = { day: 2, interest: 14 };
  const pending = migrateState({ ...legacySave(), lastDayReport: dayReport, lastNightReport: nightReport });
  assert.deepEqual(pending.lastDayReport, dayReport);
  assert.deepEqual(pending.lastNightReport, nightReport);
  assert.deepEqual(migrateState(pending), pending);
});
