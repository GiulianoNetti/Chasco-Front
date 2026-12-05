export const DAY_INTROS = [
  { story: 'day.1.story', rumor: 'day.1.rumor' },
  { story: 'day.2.story', rumor: 'day.2.rumor' },
  { story: 'day.3.story', rumor: 'day.3.rumor' },
  { story: 'day.4.story', rumor: 'day.4.rumor' },
  { story: 'day.5.story', rumor: 'day.5.rumor' },
  { story: 'day.6.story', rumor: 'day.6.rumor' },
  { story: 'day.7.story', rumor: 'day.7.rumor' }
];

export const HEADLINES = {
  1: ['headline.1.1', 'headline.1.2'],
  2: ['headline.2.1', 'headline.2.2'],
  3: ['headline.3.1', 'headline.3.2'],
  4: ['headline.4.1', 'headline.4.2'],
  5: ['headline.5.1', 'headline.5.2'],
  6: ['headline.6.1', 'headline.6.2'],
  7: ['headline.7.1', 'headline.7.2']
};

export const EVENTS = [
  { id: 'variant', minDay: 2, title: 'event.variant.title', text: 'event.variant.text', effects: { infections: 4 } },
  { id: 'supplies', minDay: 1, title: 'event.supplies.title', text: 'event.supplies.text', effects: { medical: -12 } },
  { id: 'political', minDay: 1, title: 'event.political.title', text: 'event.political.text', effects: { economy: 5, trust: -3 } },
  { id: 'forgery', minDay: 2, title: 'event.forgery.title', text: 'event.forgery.text', effects: { quarantine: -5, trust: 3 } },
  { id: 'protest', minDay: 1, title: 'event.protest.title', text: 'event.protest.text', effects: { trust: -4, economy: -2 } },
  { id: 'surge', minDay: 4, title: 'event.surge.title', text: 'event.surge.text', effects: { infections: 7, medical: -5 } },
  { id: 'donation', minDay: 1, title: 'event.donation.title', text: 'event.donation.text', effects: { medical: 10, trust: 2 } },
  { id: 'testing', minDay: 2, title: 'event.testing.title', text: 'event.testing.text', effects: { infections: -3, medical: -4 } },
  { id: 'leak', minDay: 2, title: 'event.leak.title', text: 'event.leak.text', effects: { trust: -3 } },
  { id: 'province', minDay: 3, title: 'event.province.title', text: 'event.province.text', effects: { economy: 6 } },
  { id: 'outbreak', minDay: 3, title: 'event.outbreak.title', text: 'event.outbreak.text', effects: { medical: -10, infections: 3 } },
  { id: 'blockade', minDay: 2, title: 'event.blockade.title', text: 'event.blockade.text', effects: { economy: -4, trust: -1 } },
  { id: 'mayor', minDay: 1, title: 'event.mayor.title', text: 'event.mayor.text', effects: { trust: 3 } },
  { id: 'convoy', minDay: 3, title: 'event.convoy.title', text: 'event.convoy.text', effects: { trust: 2, quarantine: -6 } },
  { id: 'inspection', minDay: 5, title: 'event.inspection.title', text: 'event.inspection.text', effects: { trust: -2, economy: 2 } },
  { id: 'blackout', minDay: 4, title: 'event.blackout.title', text: 'event.blackout.text', effects: { medical: -4, trust: -2 } }
];

// A handful of recurring faces. They are normal travelers with a line of dialogue.
export const SPECIAL_TRAVELERS = [
  {
    id: 'elena',
    day: 2,
    chance: 0.65,
    name: 'Elena Vilar',
    age: 44,
    origin: 'laPlata',
    motive: 'medical',
    line: 'special.elena'
  },
  {
    id: 'zorrilla',
    day: 4,
    chance: 0.7,
    name: 'R. Zorrilla',
    age: 51,
    origin: 'buenosAiresSur',
    motive: 'trade',
    line: 'special.zorrilla'
  },
  {
    id: 'tia',
    day: 6,
    chance: 0.75,
    name: 'Marta Aguirre',
    age: 63,
    origin: 'dolores',
    motive: 'family',
    line: 'special.marta'
  }
];

export const TIMMY_LINES = {
  first: ['timmy.line.first.1', 'timmy.line.first.2'],
  moodHigh: ['timmy.line.high.1', 'timmy.line.high.2', 'timmy.line.high.3'],
  moodMid: ['timmy.line.mid.1', 'timmy.line.mid.2'],
  moodLow: ['timmy.line.low.1', 'timmy.line.low.2', 'timmy.line.low.3'],
  hungry: ['timmy.line.hungry.1', 'timmy.line.hungry.2'],
  sick: ['timmy.line.sick.1', 'timmy.line.sick.2'],
  organ: ['timmy.line.organ.1', 'timmy.line.organ.2'],
  comfort: ['timmy.line.comfort.1', 'timmy.line.comfort.2', 'timmy.line.comfort.3'],
  play: ['timmy.line.play.1', 'timmy.line.play.2'],
  soldToy: ['timmy.line.sold.1', 'timmy.line.sold.2', 'timmy.line.sold.3'],
  night: ['timmy.line.night.1', 'timmy.line.night.2', 'timmy.line.night.3']
};

export const NEWS_TICKER = [
  'news.1', 'news.2', 'news.3', 'news.4', 'news.5', 'news.6'
];
