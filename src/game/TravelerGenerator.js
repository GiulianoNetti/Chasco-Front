import {
  FIRST_NAMES, LAST_NAMES, ORIGINS, DESTINATIONS, MOTIVES,
  SYMPTOMS, FACE_TONES, HAIR_COLORS, CLOTH_COLORS, START_YEAR
} from '../data/worldData.js';
import { SPECIAL_TRAVELERS } from '../data/story.js';
import { evaluateTraveler, maxTestAge, requiresPermit } from './RuleEngine.js';

export const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];
export const randomInt = (min, max, rng = Math.random) =>
  min + Math.floor(rng() * (max - min + 1));

export const travelerUid = () =>
  `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

function makeBase(day, rng) {
  const age = randomInt(18, 77, rng);
  const origin = pick(ORIGINS, rng);
  const motive = pick(MOTIVES, rng);
  const dni = String(randomInt(10000000, 44999999, rng));
  return {
    id: travelerUid(),
    name: `${pick(FIRST_NAMES, rng)} ${pick(LAST_NAMES, rng)}`,
    age,
    dni,
    certDni: dni,
    certAge: age,
    idExpiry: START_YEAR + randomInt(1, 8, rng),
    originId: origin.id,
    originRisk: origin.risk,
    destinationId: pick(DESTINATIONS, rng),
    motive,
    permit: requiresPermit(motive, day) ? 'special' : 'general',
    testResult: 'negative',
    testDays: randomInt(0, maxTestAge(day), rng),
    symptoms: false,
    symptomType: null,
    infected: false,
    temp: (36.1 + rng() * 1.0).toFixed(1),
    bribe: 0,
    specialLine: null,
    appearance: {
      face: pick(FACE_TONES, rng),
      hair: pick(HAIR_COLORS, rng),
      cloth: pick(CLOTH_COLORS, rng),
      mask: rng() < 0.5,
      glasses: rng() < 0.25,
      hat: rng() < 0.18,
      hairStyle: randomInt(0, 3, rng),
      height: 0.94 + rng() * 0.1
    }
  };
}

function applyAnomaly(t, anomaly, day, rng) {
  switch (anomaly) {
    case 'docFake':
      t.certDni = String(Number(t.dni) + randomInt(1, 9, rng));
      break;
    case 'ageFake':
      t.certAge = Math.min(90, t.age + randomInt(2, 9, rng));
      break;
    case 'expired':
      t.idExpiry = START_YEAR - randomInt(1, 4, rng);
      break;
    case 'noPermit': {
      t.motive = pick(['tourism', 'trade', 'moving'], rng);
      if (!requiresPermit(t.motive, day)) t.motive = 'tourism';
      t.permit = 'general';
      break;
    }
    case 'positive':
      t.testResult = 'positive';
      t.infected = true;
      t.symptoms = rng() < 0.55;
      if (t.symptoms) {
        t.symptomType = pick(SYMPTOMS, rng);
        t.temp = (37.7 + rng() * 1.8).toFixed(1);
      }
      break;
    case 'oldTest':
      t.testDays = maxTestAge(day) + randomInt(1, 4, rng);
      break;
    case 'bannedZone':
      t.originId = pick(['buenosAiresSur', 'puertoNorte'], rng);
      t.originRisk = 2;
      break;
    case 'zoneQuarantine': {
      const suspected = ORIGINS.filter((o) => o.risk === 1);
      t.originId = pick(suspected, rng).id;
      t.originRisk = 1;
      break;
    }
    case 'symptoms':
      t.symptoms = true;
      t.symptomType = pick(SYMPTOMS, rng);
      t.temp = (37.6 + rng() * 1.7).toFixed(1);
      t.infected = rng() < 0.55;
      break;
    default:
      break;
  }
  return t;
}

/**
 * A "clean" plan must be allow-able even after zones become risky or permits
 * become mandatory. Otherwise the queue promise of one fair file breaks and
 * the player is punished for a document they could not have approved.
 */
function forceClean(t, day, rng) {
  const safe = ORIGINS.filter((o) => o.risk === 0);
  const origin = pick(safe, rng);
  t.originId = origin.id;
  t.originRisk = 0;
  t.testResult = 'negative';
  t.testDays = randomInt(0, maxTestAge(day), rng);
  t.symptoms = false;
  t.symptomType = null;
  t.infected = false;
  t.temp = (36.1 + rng() * 0.9).toFixed(1);
  t.certDni = t.dni;
  t.certAge = t.age;
  t.idExpiry = START_YEAR + randomInt(1, 8, rng);
  t.permit = requiresPermit(t.motive, day) ? 'special' : 'general';
  return t;
}

function planFor(day, index, rng) {
  const roll = rng();
  if (index === 0 && day >= 2) return roll < 0.5 ? 'quarantine' : 'reject';
  if (index === 1 && day === 1) return 'quarantine';
  if (roll < 0.16 + day * 0.015) return 'reject';
  if (roll < 0.46) return 'quarantine';
  if (roll < 0.58) return 'clean';
  return 'clean';
}

function anomalyForPlan(plan, day, rng) {
  if (plan === 'clean') return 'clean';
  if (plan === 'reject') {
    const options = ['docFake', 'ageFake', 'expired'];
    if (day >= 4) options.push('noPermit', 'noPermit');
    return pick(options, rng);
  }
  const options = ['positive', 'symptoms', 'oldTest'];
  if (day >= 2) options.push('zoneQuarantine');
  if (day >= 3) options.push('bannedZone');
  return pick(options, rng);
}

export function generateTraveler(day, rng = Math.random, forcedPlan = null) {
  const t = makeBase(day, rng);
  const plan = forcedPlan || planFor(day, 99, rng);
  applyAnomaly(t, anomalyForPlan(plan, day, rng), day, rng);
  if (plan === 'clean') forceClean(t, day, rng);

  // Motives requiring a permit must carry a valid one unless the anomaly removed it.
  if (requiresPermit(t.motive, day) && t.permit !== 'general') {
    t.permit = 'special';
  }

  if (day >= 2 && rng() < 0.13) {
    t.bribe = 10 + randomInt(0, 30, rng);
  }
  return t;
}

export function buildQueue(state, rng = Math.random) {
  const day = state.day;
  const size = Math.min(10, 4 + day);
  const queue = [];
  const plans = [];
  for (let i = 0; i < size; i++) plans.push(planFor(day, i, rng));

  // Guarantee at least one clean file and one clear violation on every day.
  if (!plans.includes('clean')) plans[plans.length - 1] = 'clean';
  if (!plans.some((p) => p === 'reject' || p === 'quarantine')) plans[0] = 'quarantine';

  for (let i = 0; i < size; i++) {
    const plan = plans[i];
    queue.push(generateTraveler(day, rng, plan));
  }

  // Insert one recurring character per campaign if it has not appeared yet.
  const seen = state.storyFlags?.specialSeen || [];
  const candidates = SPECIAL_TRAVELERS.filter(
    (s) => s.day <= day && !seen.includes(s.id)
  );
  if (candidates.length && rng() < 0.72) {
    const special = pick(candidates, rng);
    const t = makeBase(day, rng);
    t.name = special.name;
    t.age = special.age;
    t.originId = special.origin;
    t.originRisk = ORIGINS.find((o) => o.id === special.origin)?.risk ?? 0;
    t.motive = special.motive;
    t.permit = requiresPermit(t.motive, day) ? 'special' : 'general';
    t.specialLine = special.line;
    t.specialId = special.id;
    const specialPlan = planFor(day, 99, rng);
    applyAnomaly(t, anomalyForPlan(specialPlan, day, rng), day, rng);
    if (specialPlan === 'clean') forceClean(t, day, rng);
    // A recurring face should carry a coherent, inspectable file.
    if (t.testDays > maxTestAge(day)) t.testDays = maxTestAge(day);
    const insertAt = Math.min(queue.length - 1, 1 + Math.floor(rng() * (queue.length - 1)));
    queue[insertAt] = t;
  }

  // Special characters can overwrite a guaranteed slot. Repair the queue so
  // every day still offers at least one fair approval and one clear violation.
  const verdict = (t) => evaluateTraveler(t, day).action;
  if (!queue.some((t) => verdict(t) === 'allow')) {
    const slot = queue.findIndex((t) => !t.specialId && verdict(t) !== 'allow');
    if (slot !== -1) queue[slot] = generateTraveler(day, rng, 'clean');
  }
  if (!queue.some((t) => verdict(t) !== 'allow')) {
    const slot = queue.findIndex((t) => !t.specialId);
    if (slot !== -1) queue[slot] = generateTraveler(day, rng, 'quarantine');
  }

  return queue;
}

export function dayEventIndex(size, rng = Math.random) {
  return size > 2 && rng() < 0.82 ? 1 + Math.floor(rng() * (size - 2)) : -1;
}
