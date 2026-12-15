// quest.js: the seed's single quest (relic, curse or beast), its true clue, and the avalanche plan for the return.
import { makeRng, mixSeed } from './rng.js';

export const QUEST_TYPES = ['relic', 'curse', 'beast'];

const RELICS = ['BELL OF KESSA', 'SUNSTONE', 'SHEPHERD LAMP', 'IRON CROWN', 'FIRST CAIRN STONE'];
const CURSES = ['FROST CURSE', 'HOLLOW CURSE', 'ASH CURSE', 'SILENT CURSE'];

/** Picks the quest for a seed: exactly one, always in region 7, 8 or 9. */
export function planQuest(seed) {
  const rng = makeRng(mixSeed(seed, 7001));
  const type = rng.pick(QUEST_TYPES);
  const region = rng.range(7, 9);
  let name;
  if (type === 'relic') name = rng.pick(RELICS);
  else if (type === 'curse') name = rng.pick(CURSES);
  else name = 'THE GREY MAW';
  return { type, region, name, done: false, hits: 0, x: -1, y: -1 };
}

/** The quest line shown in the always-on quest strip. */
export function questTitle(q) {
  if (q.type === 'relic') return `RECOVER THE ${q.name}`;
  if (q.type === 'curse') return `BREAK THE ${q.name} TOTEM`;
  return `DRIVE OUT ${q.name}`;
}

/** The true clue: it names the quest's real region number and that region's name. */
export function clueText(q, regionName) {
  const where = `REGION ${q.region} (${regionName})`;
  if (q.type === 'relic') return `cairn note: "the ${q.name.toLowerCase()} lies guarded in ${where}"`;
  if (q.type === 'curse') return `cairn note: "the totem Y stands in ${where}"`;
  return `cairn note: "the Maw M dens in ${where}"`;
}

/** Reads the region number back out of a clue: the tests use it to prove the clue is true. */
export function clueRegion(clue) {
  const m = /REGION (\d)/.exec(clue);
  return m ? Number(m[1]) : -1;
}

export function questDoneText(q) {
  if (q.type === 'relic') return `${q.name} RECOVERED`;
  if (q.type === 'curse') return `${q.name} BROKEN`;
  return `${q.name} DRIVEN OUT`;
}

/** Totem hits needed: 3 bare-handed, 2 with the ICE AXE. Each hit costs HP. */
export function totemHitsNeeded(player) {
  return player.gear.includes('axe') ? 2 : 3;
}
export const TOTEM_BITE = 2;

/**
 * The avalanche that follows the quest: which region (2 .. quest region - 1) loses its trail,
 * and on which side (above / below the trail) the new route opens.
 */
export function planAvalanche(seed, questRegion) {
  const rng = makeRng(mixSeed(seed, 9113));
  const region = rng.range(2, Math.max(2, questRegion - 1));
  return { region, side: rng.chance(0.5) ? -1 : 1 };
}
