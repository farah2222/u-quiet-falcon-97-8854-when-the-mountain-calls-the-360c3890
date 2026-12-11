// The seed's one quest: which of the three the mountain sets, the true clue
// that points the way, and the gear that opens the way. Exactly one quest per
// seed, and the clue never lies.
import { QUESTS, QUEST_ORDER } from './config.js';

/** Pick the quest from the seed and build its record. */
export function makeQuest(rng) {
  const type = rng.pick(QUEST_ORDER);
  const def = QUESTS[type];
  return {
    type,
    name: def.name,
    short: def.short,
    target: def.target,
    gear: def.gear,
    gearRegion: def.gearRegion,
    gearNote: def.gearNote,
    clue: def.clue,
    intro: def.intro,
  };
}
