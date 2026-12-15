// beasts.js: the bestiary: each beast's letter, HP, intent cycle and home biomes, plus spawning and enraging.

/** An intent: what the beast does on its next turn. ranged hits from 2 tiles, knock pushes you, charge gains run-up. */
function I(name, dmg, fx = {}) {
  return { name, dmg, ranged: false, knock: false, charge: false, drain: 0, heal: 0, ...fx };
}

export const KINDS = {
  wolf: { letter: 'w', name: 'SNOW WOLF', hp: 10, cycle: [I('POUNCE', 4), I('MAUL', 7)], biomes: ['meadow', 'pinewood', 'glacier', 'ridge', 'summit'] },
  ram: { letter: 'r', name: 'CRAG RAM', hp: 12, cycle: [I('CHARGE', 6, { charge: true, knock: true }), I('GRAZE', 2)], biomes: ['scree', 'ridge', 'meadow'] },
  adder: { letter: 's', name: 'ROCK ADDER', hp: 7, cycle: [I('SPIT', 4, { ranged: true }), I('BITE', 3)], biomes: ['scree', 'ashfield', 'pools'] },
  wisp: { letter: 'f', name: 'FROST WISP', hp: 8, cycle: [I('FREEZE', 2, { drain: 3 }), I('CLAW', 5)], biomes: ['glacier', 'summit', 'pools'] },
  crow: { letter: 'c', name: 'THIEF CROW', hp: 6, cycle: [I('PECK', 2), I('STEAL', 1, { drain: 4 })], biomes: ['meadow', 'pinewood', 'ashfield'] },
  bats: { letter: 'b', name: 'CAVE BATS', hp: 6, cycle: [I('SWARM', 3), I('DRAIN', 3, { heal: 3 })], biomes: ['cave', 'pinewood'] },
  bear: { letter: 'B', name: 'CAVE BEAR', hp: 14, cycle: [I('SWIPE', 5), I('ROAR', 0), I('MAUL', 9)], biomes: ['cave', 'pinewood'] },
  ghoul: { letter: 'g', name: 'ASH GHOUL', hp: 9, cycle: [I('GRAB', 3, { drain: 2 }), I('RAKE', 6)], biomes: ['ashfield', 'cave'] },
  yeti: { letter: 'Y', name: 'YOUNG YETI', hp: 13, cycle: [I('SLAM', 5, { knock: true }), I('HURL ICE', 4, { ranged: true })], biomes: ['glacier', 'summit', 'ridge'] },
};

/** Quest beasts: the one you must drive out, and the warden that guards a relic. */
export const QUEST_KINDS = {
  maw: { letter: 'M', name: 'THE GREY MAW', hp: 22, cycle: [I('HOWL', 0, { drain: 3 }), I('POUNCE', 6), I('MAUL', 9, { knock: true })], biomes: [] },
  warden: { letter: 'G', name: 'RELIC WARDEN', hp: 16, cycle: [I('SLAM', 6, { knock: true }), I('GUARD', 2), I('CRUSH', 8)], biomes: [] },
};

export function kindOf(beast) {
  return KINDS[beast.kind] || QUEST_KINDS[beast.kind];
}

/** Ordinary kinds whose home biome matches; every biome has at least two. */
export function kindsForBiome(biome) {
  const list = Object.keys(KINDS).filter((k) => KINDS[k].biomes.includes(biome));
  return list.length ? list : ['wolf', 'crow'];
}

let nextId = 1;
export function makeBeast(kind, x, y, opts = {}) {
  const k = KINDS[kind] || QUEST_KINDS[kind];
  const b = {
    id: opts.id ?? nextId++,
    kind,
    letter: k.letter,
    name: k.name,
    x,
    y,
    hp: k.hp,
    maxHp: k.hp,
    phase: opts.phase ?? 0,
    cycle: k.cycle.map((c) => ({ ...c })),
    enraged: false,
    dazed: 0,
    dead: false,
    quest: !!opts.quest,
  };
  if (opts.enraged) enrage(b);
  return b;
}

/** Return-journey rage: +4 HP and a FRENZY intent that hits harder than anything in its cycle. */
export function enrage(b) {
  if (b.enraged) return b;
  b.enraged = true;
  b.maxHp += 4;
  b.hp += 4;
  const top = Math.max(...b.cycle.map((c) => c.dmg));
  b.cycle = [I('FRENZY', top + 1), ...b.cycle];
  b.phase = 0;
  return b;
}

export function currentIntent(b) {
  return b.cycle[b.phase % b.cycle.length];
}

export function nextIntent(b) {
  return b.cycle[(b.phase + 1) % b.cycle.length];
}

/** "MAUL 7 +KNOCK" style text for an intent. */
export function intentText(it) {
  let s = `${it.name} ${it.dmg}`;
  if (it.ranged) s += ' RANGED';
  if (it.knock) s += ' +KNOCK';
  if (it.drain) s += ` -${it.drain}STA`;
  if (it.heal) s += ` +${it.heal}HEAL`;
  return s;
}
