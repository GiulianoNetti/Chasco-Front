export const TOTAL_DAYS = 7;
export const START_YEAR = 2031;

export const FIRST_NAMES = [
  'Lucía', 'Mateo', 'Sofía', 'Joaquín', 'Valentina', 'Tomás', 'Camila', 'Bruno',
  'Julieta', 'Facundo', 'Martina', 'Nicolás', 'Agustina', 'Santiago', 'Florencia',
  'Ignacio', 'Milagros', 'Lautaro', 'Abril', 'Franco', 'Micaela', 'Gonzalo',
  'Rocío', 'Ezequiel', 'Paula', 'Matías', 'Candela', 'Leandro', 'Noelia', 'Damián',
  'Brenda', 'Emiliano', 'Ailén', 'Rodrigo', 'Carolina', 'Hernán', 'Daniela',
  'Maximiliano', 'Belén', 'Alejandro', 'Esteban', 'Irene', 'Ramiro', 'Malena'
];

export const LAST_NAMES = [
  'Gómez', 'Fernández', 'Rodríguez', 'López', 'Martínez', 'Pereyra', 'Sosa',
  'Benítez', 'Acosta', 'Ruiz', 'Molina', 'Ortiz', 'Giménez', 'Romero', 'Díaz',
  'Herrera', 'Medina', 'Castro', 'Vega', 'Ríos', 'Aguirre', 'Luna', 'Cabrera',
  'Flores', 'Domínguez', 'Navarro', 'Peralta', 'Suárez', 'Ibarra', 'Quiroga',
  'Maidana', 'Godoy', 'Bustos', 'Paz', 'Villalba', 'Echeverría', 'Barrios'
];

// risk: 0 local / 1 suspected zone / 2 banned zone
export const ORIGINS = [
  { id: 'lezama', risk: 0 },
  { id: 'dolores', risk: 0 },
  { id: 'castelli', risk: 0 },
  { id: 'pila', risk: 0 },
  { id: 'chascomusRural', risk: 0 },
  { id: 'generalBelgrano', risk: 0 },
  { id: 'laPlata', risk: 1 },
  { id: 'marDelPlata', risk: 1 },
  { id: 'brandsen', risk: 1 },
  { id: 'berisso', risk: 1 },
  { id: 'buenosAiresSur', risk: 2 },
  { id: 'puertoNorte', risk: 2 }
];

export const DESTINATIONS = [
  'center', 'gandara', 'lagoon', 'hospital', 'industrial', 'parqueGirado',
  'costanera', 'busTerminal', 'market', 'trainingCenter'
];

export const MOTIVES = [
  'work', 'family', 'trade', 'tourism', 'humanitarian', 'study', 'legal', 'moving', 'medical'
];

export const MOTIVE_ES = {
  work: 'Trabajo', family: 'Familiar', trade: 'Comercio', tourism: 'Turismo',
  humanitarian: 'Humanitario', study: 'Estudio', legal: 'Trámite legal',
  moving: 'Mudanza', medical: 'Atención médica'
};

export const SYMPTOMS = ['fever', 'breathing', 'sweat', 'cough'];
export const FACE_TONES = ['#c98d63', '#a86d49', '#e0ad82', '#7c4c32', '#b57a55'];
export const HAIR_COLORS = ['#171412', '#3b2615', '#8f6c31', '#8a8984', '#55241a', '#2a2018'];
export const CLOTH_COLORS = ['#384b3a', '#6c3838', '#344760', '#6b6136', '#4b385d', '#3d3d3d', '#5a4732'];

export const MAX_TRAVELERS = 10;

export const initialGameState = () => ({
  version: 3,
  day: 1,
  phase: 'work',
  indicators: {
    infections: 5,
    economy: 70,
    trust: 70,
    medical: 80,
    quarantine: 60
  },
  money: 40,
  debt: 300,
  timmyHealth: 100,
  timmyHealthMax: 100,
  timmyMood: 82,
  relation: 80,
  hunger: false,
  medicineUsed: false,
  gamblingHeat: 0,
  corruption: 0,
  totalBets: 0,
  totalGamblingLoss: 0,
  totalGamblingWin: 0,
  soldItems: [],
  timmyOrganSold: false,
  fired: false,
  dead: false,
  firedReason: null,
  queue: [],
  travelerIndex: 0,
  dayStats: {
    processed: 0,
    allowed: 0,
    denied: 0,
    quarantined: 0,
    correct: 0,
    errors: 0,
    c0: 5,
    e0: 70,
    t0: 70,
    m0: 80
  },
  eventAt: -1,
  eventDone: false,
  currentEvent: null,
  storyFlags: {},
  lastDayReport: null,
  lastNightReport: null,
  createdAt: Date.now(),
  updatedAt: Date.now()
});
