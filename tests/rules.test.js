import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actionToKey,
  evaluateTraveler,
  isHighRisk,
  isSuspectedZone,
  maxTestAge,
  motiveLabelKey,
  requiresPermit,
  rulesForDay,
  targetAccuracy,
  travelersForDay
} from '../src/game/RuleEngine.js';
import { baseTraveler } from './helpers.js';

test('maxTestAge tightens from day 5', () => {
  for (const day of [1, 2, 3, 4]) assert.equal(maxTestAge(day), 3);
  for (const day of [5, 6, 7]) assert.equal(maxTestAge(day), 2);
});

test('origin risk helpers use the world data', () => {
  assert.equal(isHighRisk('buenosAiresSur'), true);
  assert.equal(isHighRisk('lezama'), false);
  assert.equal(isSuspectedZone('brandsen'), true);
  assert.equal(isSuspectedZone('buenosAiresSur'), false);
});

test('permits are only required under the documented rules', () => {
  assert.equal(requiresPermit('tourism', 3), false);
  assert.equal(requiresPermit('tourism', 4), true);
  assert.equal(requiresPermit('trade', 4), true);
  assert.equal(requiresPermit('moving', 4), false);
  assert.equal(requiresPermit('moving', 6), true);
  assert.equal(requiresPermit('work', 7), false);
  assert.equal(requiresPermit('humanitarian', 7), false);
});

test('rulesForDay grows across the campaign', () => {
  assert.equal(rulesForDay(1).length, 3);
  assert.ok(rulesForDay(2).some((r) => r.key === 'rule.zoneQuarantine'));
  assert.ok(rulesForDay(3).some((r) => r.key === 'rule.zoneBan'));
  assert.ok(rulesForDay(3).some((r) => r.key === 'rule.humanitarian'));
  assert.ok(rulesForDay(4).some((r) => r.key === 'rule.permit'));
  assert.ok(rulesForDay(6).some((r) => r.key === 'rule.permitExtended'));
});

test('pacing helpers scale with the day', () => {
  assert.equal(travelersForDay(1), 5);
  assert.equal(travelersForDay(7), 10);
  assert.equal(targetAccuracy(1), 60);
  assert.equal(targetAccuracy(4), 70);
});

test('a clean file is allowed on day 1', () => {
  const verdict = evaluateTraveler(baseTraveler(), 1);
  assert.equal(verdict.action, 'allow');
  assert.equal(verdict.issues[0].key, 'reason.allGood');
});

test('document mismatches are rejections, not quarantines', () => {
  const dni = evaluateTraveler(baseTraveler({ certDni: '30111999' }), 1);
  assert.equal(dni.action, 'deny');
  assert.equal(dni.issues[0].key, 'reason.dniMismatch');

  const age = evaluateTraveler(baseTraveler({ certAge: 50 }), 1);
  assert.equal(age.action, 'deny');
  assert.equal(age.issues[0].key, 'reason.ageMismatch');

  const expired = evaluateTraveler(baseTraveler({ idExpiry: 2029 }), 1);
  assert.equal(expired.action, 'deny');
  assert.equal(expired.issues[0].key, 'reason.expiredId');
});

test('a required but missing permit is rejected from day 4', () => {
  const traveler = baseTraveler({ motive: 'tourism', permit: 'general' });
  assert.equal(evaluateTraveler(traveler, 3).action, 'allow');
  const verdict = evaluateTraveler(traveler, 4);
  assert.equal(verdict.action, 'deny');
  assert.equal(verdict.issues[0].key, 'reason.missingPermit');
});

test('health flags send the traveller to quarantine', () => {
  assert.equal(evaluateTraveler(baseTraveler({ testResult: 'positive' }), 1).action, 'quarantine');
  assert.equal(evaluateTraveler(baseTraveler({ testDays: 4 }), 1).action, 'quarantine');
  assert.equal(evaluateTraveler(baseTraveler({ symptoms: true }), 1).action, 'quarantine');
  assert.equal(evaluateTraveler(baseTraveler({ originId: 'buenosAiresSur', originRisk: 2 }), 3).action, 'quarantine');
  assert.equal(evaluateTraveler(baseTraveler({ originId: 'brandsen', originRisk: 1 }), 2).action, 'quarantine');
});

test('health rules do not apply earlier than their day', () => {
  assert.equal(evaluateTraveler(baseTraveler({ originId: 'buenosAiresSur', originRisk: 2 }), 2).action, 'allow');
  assert.equal(evaluateTraveler(baseTraveler({ originId: 'brandsen', originRisk: 1 }), 1).action, 'allow');
});

test('rejections win over quarantine reasons', () => {
  const traveler = baseTraveler({ certDni: '1', testResult: 'positive', symptoms: true });
  const verdict = evaluateTraveler(traveler, 2);
  assert.equal(verdict.action, 'deny');
  assert.equal(verdict.issues[0].key, 'reason.dniMismatch');
});

test('humanitarian cases get the special suffix', () => {
  const traveler = baseTraveler({ motive: 'humanitarian', testResult: 'positive' });
  assert.equal(evaluateTraveler(traveler, 2).action, 'quarantine');
  const verdict = evaluateTraveler(traveler, 3);
  assert.equal(verdict.action, 'quarantine');
  assert.equal(verdict.issues[0].suffix, 'reason.humanitarianSuffix');
});

test('action and motive labels are stable keys', () => {
  assert.equal(actionToKey.allow, 'action.allow');
  assert.equal(actionToKey.deny, 'action.deny');
  assert.equal(actionToKey.quarantine, 'action.quarantine');
  assert.equal(motiveLabelKey('tourism'), 'motive.tourism');
});
