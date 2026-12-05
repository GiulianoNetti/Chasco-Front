import test from 'node:test';
import assert from 'node:assert/strict';
import { ENDINGS, endingScore, evaluateEnding } from '../src/data/endings.js';
import { baseState } from './helpers.js';

const ids = new Set(ENDINGS.map((e) => e.id));

test('ending catalogue is complete and unique', () => {
  assert.equal(ids.size, ENDINGS.length);
  for (const ending of ENDINGS) {
    assert.equal(typeof ending.title, 'string');
    assert.equal(typeof ending.text, 'string');
    assert.equal(typeof ending.epilogue, 'string');
  }
});

test('a quiet campaign ends in nobody', () => {
  assert.equal(evaluateEnding(baseState(), 70), 'nobody');
});

test('hard failures win in priority order', () => {
  assert.equal(evaluateEnding(baseState({ dead: true }), 0), 'bullet');
  assert.equal(
    evaluateEnding(baseState({ dead: true, timmyOrganSold: true }), 0),
    'bullet'
  );
  assert.equal(
    evaluateEnding(baseState({ timmyOrganSold: true, fired: true, timmyMood: 0 }), 0),
    'organ'
  );
  assert.equal(
    evaluateEnding(baseState({ fired: true, timmyMood: 0 }), 0),
    'fired'
  );
});

test('each condition maps to its ending', () => {
  const cases = [
    [{ timmyMood: 0 }, 'timmyLost'],
    [{ relation: 0 }, 'timmyLost'],
    [{ timmyHealth: 0 }, 'timmySick'],
    [{ debt: 650 }, 'debt'],
    [{ corruption: 4 }, 'corrupt'],
    [{ indicators: { ...baseState().indicators, infections: 100 } }, 'collapse'],
    [{ indicators: { ...baseState().indicators, medical: 0 } }, 'collapse'],
    [{ indicators: { ...baseState().indicators, economy: 0 } }, 'economy'],
    [{ indicators: { ...baseState().indicators, trust: 0 } }, 'emergency'],
    [{ indicators: { ...baseState().indicators, infections: 60 } }, 'border'],
    [{ totalBets: 1 }, 'house']
  ];
  for (const [patch, expected] of cases) {
    const ending = evaluateEnding(baseState(patch), 60);
    assert.equal(ending, expected);
    assert.ok(ids.has(ending));
  }
});

test('organ sale outranks the family collapse it causes', () => {
  const state = baseState({ timmyOrganSold: true, timmyMood: 0, relation: 0, timmyHealth: 1 });
  assert.equal(evaluateEnding(state, 50), 'organ');
});

test('score is finite and bounded', () => {
  const good = endingScore(baseState(), 100);
  assert.ok(Number.isFinite(good));
  assert.ok(good >= 0 && good <= 100);
  const terrible = baseState({
    timmyMood: 0,
    timmyHealth: 0,
    indicators: { infections: 120, economy: 0, trust: 0, medical: 0, quarantine: 0 }
  });
  const score = endingScore(terrible, 0);
  assert.ok(score >= 0 && score <= 100);
  assert.ok(good > score);
});
