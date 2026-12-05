import { ORIGINS, MOTIVES, START_YEAR } from '../data/worldData.js';

export const maxTestAge = (day) => (day >= 5 ? 2 : 3);

export const isHighRisk = (originId) =>
  ORIGINS.find((o) => o.id === originId)?.risk === 2;

export const isSuspectedZone = (originId) =>
  ORIGINS.find((o) => o.id === originId)?.risk === 1;

export const requiresPermit = (motive, day) =>
  day >= 4 &&
  (motive === 'tourism' ||
    motive === 'trade' ||
    (day >= 6 && motive === 'moving'));

export function rulesForDay(day) {
  const rules = [
    { key: 'rule.id', vars: {} },
    { key: 'rule.test', vars: { days: maxTestAge(day) } },
    { key: 'rule.symptoms', vars: {} }
  ];
  if (day >= 2) rules.push({ key: 'rule.zoneQuarantine', vars: {} });
  if (day >= 3) rules.push({ key: 'rule.zoneBan', vars: {} });
  if (day >= 3) rules.push({ key: 'rule.humanitarian', vars: {} });
  if (day >= 4) {
    rules.push({
      key: day >= 6 ? 'rule.permitExtended' : 'rule.permit',
      vars: {}
    });
  }
  return rules;
}

export function targetAccuracy(day) {
  return day < 4 ? 60 : 70;
}

export function travelersForDay(day) {
  return Math.min(10, 4 + day);
}

/**
 * Evaluate the correct decision for a traveler.
 * Returns { action, issues, summary } where issues are localized keys.
 */
export function evaluateTraveler(traveler, day) {
  const rejection = [];
  const quarantine = [];
  const humanitarian = traveler.motive === 'humanitarian' && day >= 3;

  const healthIssue = (key, vars = {}) => {
    if (humanitarian) {
      quarantine.push({
        key,
        vars,
        suffix: 'reason.humanitarianSuffix'
      });
    } else {
      quarantine.push({ key, vars });
    }
  };

  if (traveler.dni !== traveler.certDni) {
    rejection.push({ key: 'reason.dniMismatch', vars: {} });
  }
  if (traveler.age !== traveler.certAge) {
    rejection.push({ key: 'reason.ageMismatch', vars: {} });
  }
  if (traveler.idExpiry < START_YEAR) {
    rejection.push({ key: 'reason.expiredId', vars: {} });
  }
  if (requiresPermit(traveler.motive, day) && traveler.permit !== 'special') {
    rejection.push({ key: 'reason.missingPermit', vars: {} });
  }
  if (traveler.testResult === 'positive') {
    healthIssue('reason.positive');
  }
  if (traveler.testDays > maxTestAge(day)) {
    healthIssue('reason.oldTest', { days: maxTestAge(day) });
  }
  if (day >= 3 && isHighRisk(traveler.originId)) {
    healthIssue('reason.highRisk');
  }
  if (traveler.symptoms) {
    quarantine.push({ key: 'reason.symptoms', vars: {} });
  }
  if (day >= 2 && isSuspectedZone(traveler.originId)) {
    quarantine.push({ key: 'reason.zoneQuarantine', vars: {} });
  }

  const action = rejection.length
    ? 'deny'
    : quarantine.length
      ? 'quarantine'
      : 'allow';

  const issues = rejection.length ? rejection : quarantine.length ? quarantine : [
    { key: 'reason.allGood', vars: {} }
  ];

  return { action, issues, summary: issues[0] };
}

export const actionToKey = {
  allow: 'action.allow',
  deny: 'action.deny',
  quarantine: 'action.quarantine'
};

export function motiveLabelKey(motive) {
  return `motive.${motive}`;
}

export function motiveIsKnown(motive) {
  return MOTIVES.includes(motive);
}
