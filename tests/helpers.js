/** Deterministic PRNG so generation tests never flake. */
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function baseTraveler(overrides = {}) {
  return {
    id: 't_test',
    name: 'Ana Gómez',
    age: 34,
    dni: '30111222',
    certDni: '30111222',
    certAge: 34,
    idExpiry: 2036,
    originId: 'lezama',
    originRisk: 0,
    destinationId: 'chascomus',
    motive: 'work',
    permit: 'general',
    testResult: 'negative',
    testDays: 1,
    symptoms: false,
    symptomType: null,
    infected: false,
    temp: '36.4',
    bribe: 0,
    specialLine: null,
    appearance: {
      face: '#d8a67c',
      hair: '#3a2a1c',
      cloth: '#4a5a6a',
      mask: false,
      glasses: false,
      hat: false,
      hairStyle: 0,
      height: 1
    },
    ...overrides
  };
}

export function baseState(overrides = {}) {
  return {
    day: 1,
    phase: 'work',
    money: 40,
    debt: 300,
    corruption: 0,
    dead: false,
    fired: false,
    timmyHealth: 100,
    timmyHealthMax: 100,
    timmyMood: 80,
    relation: 80,
    timmyOrganSold: false,
    totalBets: 0,
    totalGamblingLoss: 0,
    indicators: {
      infections: 3,
      economy: 70,
      trust: 70,
      medical: 80,
      quarantine: 60
    },
    ...overrides
  };
}
