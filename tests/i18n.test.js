import test from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS, createLocalizer } from '../src/data/i18n.js';
import { ENDINGS } from '../src/data/endings.js';

const esKeys = Object.keys(STRINGS.es).sort();
const enKeys = Object.keys(STRINGS.en).sort();

test('Spanish and English expose exactly the same keys', () => {
  assert.deepEqual(
    esKeys.filter((k) => !STRINGS.en[k]),
    [],
    'missing English keys'
  );
  assert.deepEqual(
    enKeys.filter((k) => !STRINGS.es[k]),
    [],
    'missing Spanish keys'
  );
});

test('every string is a non-empty string in both languages', () => {
  for (const lang of ['es', 'en']) {
    for (const [key, value] of Object.entries(STRINGS[lang])) {
      assert.equal(typeof value, 'string', `${lang}.${key}`);
      assert.ok(value.length > 0, `${lang}.${key} is empty`);
    }
  }
});

test('every ending has a localized hint for the registry', () => {
  for (const ending of ENDINGS) {
    for (const lang of ['es', 'en']) {
      const hint = STRINGS[lang][`ending.${ending.id}.hint`];
      assert.equal(typeof hint, 'string', `${lang} hint for ${ending.id}`);
      assert.ok(hint.length > 0, `${lang} hint for ${ending.id} is empty`);
    }
  }
});

test('localizer interpolates and preserves unknown placeholders', () => {
  const { t } = createLocalizer('es');
  assert.match(t('game.titleMain'), /CHASCOM/);
  assert.equal(t('missing.key'), 'missing.key');
  const interpolated = t('day.start', { day: 4 });
  assert.match(interpolated, /4/);
  assert.match(t('rule.test', { days: 2 }), /2/);
  assert.equal(t('hud.stampHint').includes('{'), false);
});

test('language switch returns the requested dictionary', () => {
  const en = createLocalizer('en');
  assert.match(en.t('game.titleMain'), /CHASCOM/);
  assert.match(en.t('action.allow').toLowerCase(), /allow|admit/);
  const unknown = createLocalizer('fr');
  assert.equal(unknown.lang, 'fr');
  assert.equal(unknown.t('game.titleSub'), STRINGS.es['game.titleSub']);
});

test('money placeholders are not double-prefixed by the localizer', () => {
  const { t } = createLocalizer('en');
  // Callers format amounts with `$` before interpolation.
  assert.equal(
    t('gamble.slots.win', { amount: '$10' }).includes('$$'),
    false
  );
  assert.equal(
    t('home.moneyLine', { money: '$10', debt: '$30' }).includes('$$'),
    false
  );
  // Raw-number templates keep their literal dollar sign.
  assert.equal(t('traveler.bribe', { amount: 10 }).includes('$10'), true);
});
