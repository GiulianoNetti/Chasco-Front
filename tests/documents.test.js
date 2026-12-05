import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDocuments } from '../src/game/Documents.js';
import { Locale } from '../src/core/Locale.js';
import { formatDate } from '../src/core/utils.js';
import { baseTraveler } from './helpers.js';

const locale = new Locale('es');

test('four documents are produced with stable ids', () => {
  const docs = buildDocuments(baseTraveler(), 1, locale);
  assert.deepEqual(docs.map((d) => d.id), ['id', 'cert', 'permit', 'test']);
  for (const doc of docs) {
    assert.ok(doc.titleText.length > 3);
    assert.ok(doc.subtitleText.length > 3);
    assert.ok(Array.isArray(doc.fields) && doc.fields.length >= 4);
    assert.equal(typeof doc.barcodeSeed, 'number');
    for (const field of doc.fields) {
      assert.ok(field.label && field.value !== undefined);
    }
  }
});

test('documents carry the traveller data and the visible anomalies', () => {
  const traveler = baseTraveler({ dni: '30111222', certDni: '30111999', testDays: 5 });
  const [id, cert, , health] = buildDocuments(traveler, 4, locale);
  assert.equal(id.fields.find((f) => f.key === 'dni').value, '30111222');
  assert.equal(cert.fields.find((f) => f.key === 'dni').value, '30111999');
  assert.match(cert.fields.find((f) => f.key === 'temperature').value, /°C/);
  assert.match(health.fields.find((f) => f.key === 'date').value, /^\d{2}\/03\/2031$/);
});

test('permit type and expiry are rendered for inspection', () => {
  const traveler = baseTraveler({ permit: 'special', idExpiry: 2035, motive: 'tourism' });
  const [id, , permit] = buildDocuments(traveler, 4, locale);
  assert.equal(id.fields.find((f) => f.key === 'expiry').value, formatDate(1, 2035));
  assert.match(permit.fields.find((f) => f.key === 'permitType').value, /especial/i);
});

test('positive tests and symptoms are legible', () => {
  const traveler = baseTraveler({ testResult: 'positive', symptoms: true, temp: '38.2' });
  const [id, cert, , health] = buildDocuments(traveler, 1, locale);
  assert.match(cert.fields.find((f) => f.key === 'declaredHealth').value, /síntomas/i);
  assert.match(health.fields.find((f) => f.key === 'result').value, /positivo/i);
  assert.match(cert.fields.find((f) => f.key === 'temperature').value, /38\.2/);
  assert.ok(id.fields.find((f) => f.key === 'name').value.includes('Ana'));
});
