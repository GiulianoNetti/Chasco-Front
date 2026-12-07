const SAVE_VERSION = 3;

/**
 * Fictional place ids that were renamed after the initial save format.
 * Keeping the map here lets old campaigns keep their queue and documents.
 */
const DESTINATION_ALIASES = Object.freeze({
  technicalSchool: 'trainingCenter'
});

function migrateTraveler(traveler) {
  if (!traveler || typeof traveler !== 'object') return traveler;
  const destinationId = DESTINATION_ALIASES[traveler.destinationId];
  if (!destinationId) return traveler;
  return { ...traveler, destinationId };
}

/**
 * Idempotent, non-destructive save migration. It only rewrites known legacy
 * ids and leaves every other field (economy, Timmy, indicators, queue order)
 * untouched. Safe to run on every load and before every write.
 */
export function migrateState(state) {
  if (!state || typeof state !== 'object') return state;
  const next = { ...state };
  if (Array.isArray(state.queue)) {
    let changed = false;
    const queue = state.queue.map((traveler) => {
      const migrated = migrateTraveler(traveler);
      if (migrated !== traveler) changed = true;
      return migrated;
    });
    if (changed) next.queue = queue;
  }
  // Report snapshots let a campaign resume on the exact report it was reading.
  // Older saves simply have no pending report.
  next.lastDayReport = state.lastDayReport ?? null;
  next.lastNightReport = state.lastNightReport ?? null;
  next.version = SAVE_VERSION;
  return next;
}

export { SAVE_VERSION, DESTINATION_ALIASES };
