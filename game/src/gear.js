// gear.js: the five pieces of gear, the gate each one opens, each gate's ALT price, and each gear's duel verb.

export const GEAR = {
  axe: { id: 'axe', name: 'ICE AXE', glyph: '/', gate: 'cliff', verb: 'anchor' },
  crampons: { id: 'crampons', name: 'CRAMPONS', glyph: 'W', gate: 'icefall', verb: 'kick' },
  rope: { id: 'rope', name: 'ROPE', glyph: '&', gate: 'chasm', verb: 'lasso' },
  lantern: { id: 'lantern', name: 'LANTERN', glyph: 'i', gate: 'dark', verb: 'flare' },
  cloak: { id: 'cloak', name: 'CLOAK', glyph: 'Q', gate: 'storm', verb: 'vanish' },
};

export const GEAR_ORDER = ['axe', 'crampons', 'rope', 'lantern', 'cloak'];

/**
 * Gates: a wall across the whole region with one trail opening that needs the gear, and one ALT cell
 * anyone can cross for a fixed price in HP and stamina.
 */
export const GATES = {
  icefall: { id: 'icefall', name: 'ICEFALL', need: 'crampons', biome: 'glacier', wall: '=', alt: 'FREE-CLIMB', altHp: 5, altSta: 0 },
  chasm: { id: 'chasm', name: 'CHASM', need: 'rope', biome: 'ridge', wall: 'v', alt: 'DOWN-CLIMB', altHp: 6, altSta: 0 },
  dark: { id: 'dark', name: 'DARK DROP', need: 'lantern', biome: 'cave', wall: '#', alt: 'GROPE BLIND', altHp: 3, altSta: 3 },
  cliff: { id: 'cliff', name: 'CLIFF BAND', need: 'axe', biome: 'scree', wall: '#', alt: 'HAND-JAM', altHp: 4, altSta: 2 },
  storm: { id: 'storm', name: 'ASH STORM', need: 'cloak', biome: 'ashfield', wall: ';', alt: 'RUN THE ASH', altHp: 4, altSta: 2 },
};

/** The gate a biome carries, or null (meadow, pinewood, pools and summit have none). */
export function gateForBiome(biome) {
  for (const g of Object.values(GATES)) if (g.biome === biome) return g;
  return null;
}

/** "-5 HP" or "-3 HP -3 STA": the exact ALT price, shown on the map and in the panel. */
export function altPriceText(gate) {
  return `-${gate.altHp} HP` + (gate.altSta ? ` -${gate.altSta} STA` : '');
}

/** What each gear does at a gate, in a few words for the gear bar. */
export function gearGateLine(id) {
  const gate = GATES[GEAR[id].gate];
  return `opens ${gate.name}`;
}

export function hasGear(player, id) {
  return player.gear.includes(id);
}

/** The duel verbs the player can put in row 4: one per owned gear, in pick-up order; FEINT when none. */
export function gearVerbs(player) {
  const verbs = player.gear.map((id) => GEAR[id].verb);
  return verbs.length ? verbs : ['feint'];
}
