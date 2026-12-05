// Endings are evaluated deterministically. Priority matters: the first match wins.
export const ENDINGS = [
  {
    id: 'bullet',
    title: 'ending.bullet.title',
    text: 'ending.bullet.text',
    epilogue: 'ending.bullet.epilogue',
    tone: 'red'
  },
  {
    id: 'organ',
    title: 'ending.organ.title',
    text: 'ending.organ.text',
    epilogue: 'ending.organ.epilogue',
    tone: 'red'
  },
  {
    id: 'fired',
    title: 'ending.fired.title',
    text: 'ending.fired.text',
    epilogue: 'ending.fired.epilogue',
    tone: 'red'
  },
  {
    id: 'timmyLost',
    title: 'ending.timmyLost.title',
    text: 'ending.timmyLost.text',
    epilogue: 'ending.timmyLost.epilogue',
    tone: 'red'
  },
  {
    id: 'timmySick',
    title: 'ending.timmySick.title',
    text: 'ending.timmySick.text',
    epilogue: 'ending.timmySick.epilogue',
    tone: 'red'
  },
  {
    id: 'debt',
    title: 'ending.debt.title',
    text: 'ending.debt.text',
    epilogue: 'ending.debt.epilogue',
    tone: 'red'
  },
  {
    id: 'corrupt',
    title: 'ending.corrupt.title',
    text: 'ending.corrupt.text',
    epilogue: 'ending.corrupt.epilogue',
    tone: 'red'
  },
  {
    id: 'collapse',
    title: 'ending.collapse.title',
    text: 'ending.collapse.text',
    epilogue: 'ending.collapse.epilogue',
    tone: 'red'
  },
  {
    id: 'economy',
    title: 'ending.economy.title',
    text: 'ending.economy.text',
    epilogue: 'ending.economy.epilogue',
    tone: 'amber'
  },
  {
    id: 'emergency',
    title: 'ending.emergency.title',
    text: 'ending.emergency.text',
    epilogue: 'ending.emergency.epilogue',
    tone: 'amber'
  },
  {
    id: 'border',
    title: 'ending.border.title',
    text: 'ending.border.text',
    epilogue: 'ending.border.epilogue',
    tone: 'amber'
  },
  {
    id: 'house',
    title: 'ending.house.title',
    text: 'ending.house.text',
    epilogue: 'ending.house.epilogue',
    tone: 'amber'
  },
  {
    id: 'nobody',
    title: 'ending.nobody.title',
    text: 'ending.nobody.text',
    epilogue: 'ending.nobody.epilogue',
    tone: 'grey'
  }
];

// Evaluated at the end of day 7, or earlier on hard failures.
export function evaluateEnding(state, accuracy) {
  const ind = state.indicators;
  if (state.dead) return 'bullet';
  if (state.timmyOrganSold) return 'organ';
  if (state.fired) return 'fired';
  if (state.timmyMood <= 0 || state.relation <= 0) return 'timmyLost';
  if (state.timmyHealth <= 0) return 'timmySick';
  if (state.debt >= 650) return 'debt';
  if (state.corruption >= 4) return 'corrupt';
  if (ind.infections >= 100 || ind.medical <= 0) return 'collapse';
  if (ind.economy <= 0) return 'economy';
  if (ind.trust <= 0) return 'emergency';
  if (ind.infections >= 60) return 'border';
  if (state.totalBets > 0) return 'house';
  return 'nobody';
}

export function endingScore(state, accuracy) {
  const i = state.indicators;
  const base =
    (100 - i.infections) * 0.28 +
    i.economy * 0.16 +
    i.trust * 0.16 +
    i.medical * 0.1 +
    i.quarantine * 0.05 +
    accuracy * 0.15 +
    state.timmyMood * 0.05 +
    state.timmyHealth * 0.05;
  return Math.max(0, Math.min(100, Math.round(base)));
}
