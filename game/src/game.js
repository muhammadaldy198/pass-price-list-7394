// game.js: the run itself: state, keyboard turns, movement, gates, duels, quest, the changed return journey, death and victory.
import { generateWorld, tileAt, playerCanEnter, beastCanEnter, sealTrail, MAP_W, MAP_H, REGION_COUNT } from './world.js';
import { makeBeast, enrage, kindsForBiome } from './beasts.js';
import { GEAR, GATES, altPriceText } from './gear.js';
import { resolveCard, applyOutcome, slotCards, forecast, cheb } from './combat.js';
import { questTitle, questDoneText, totemHitsNeeded, TOTEM_BITE } from './quest.js';
import { makeRng, mixSeed } from './rng.js';

export const DEFAULT_SEED = 1844;
const CHASE_RANGE = 6;

export function newGame(seed = DEFAULT_SEED) {
  const world = generateWorld(seed);
  const start = world.regions[0];
  const state = {
    seed,
    world,
    region: 1,
    player: { x: 0, y: start.entryY, hp: 30, maxHp: 30, sta: 10, maxSta: 10, gear: [] },
    beasts: world.regions.map((r) => r.spawns.map((s) => makeBeast(s.kind, s.x, s.y, { quest: s.quest }))),
    gearItems: world.gear.map((g) => ({ ...g })),
    quest: { ...world.quest },
    mode: 'explore',
    duel: null,
    returning: false,
    change: null,
    outcome: null,
    turns: 0,
    kills: 0,
    gatesGear: 0,
    gatesAlt: 0,
    route: [1],
    maxRegion: 1,
    verbIndex: 0,
    message: 'The mountain calls. Head east along the trail.',
    notice: null,
  };
  return state;
}

export function currentRegion(state) {
  return state.world.regions[state.region - 1];
}

export function regionBeasts(state, n = state.region) {
  return state.beasts[n - 1];
}

export function aliveBeasts(state, n = state.region) {
  return regionBeasts(state, n).filter((b) => !b.dead);
}

/** In the dark cave without a LANTERN the beasts' intents are hidden ("INTENT ???"). */
export function isDark(state) {
  return currentRegion(state).dark && !state.player.gear.includes('lantern');
}

export function duelBeast(state) {
  if (!state.duel) return null;
  return regionBeasts(state).find((b) => b.id === state.duel.beastId) || null;
}

/** The context the resolver reads: you, the beast, the region and the other beasts that can block a shove. */
export function duelContext(state) {
  const beast = duelBeast(state);
  return {
    player: state.player,
    beast,
    region: currentRegion(state),
    others: aliveBeasts(state).filter((b) => b !== beast),
    dark: isDark(state),
  };
}

/** The duel panel's forecast rows: the same resolveCard() that playCard() uses. */
export function duelForecast(state) {
  if (state.mode !== 'duel') return [];
  return forecast(duelContext(state), state.verbIndex);
}

function say(state, msg) {
  state.message = msg;
}

function die(state, cause) {
  state.player.hp = 0;
  state.mode = 'over';
  state.duel = null;
  state.outcome = { result: 'DEATH', cause };
}

function win(state) {
  state.mode = 'over';
  state.duel = null;
  state.outcome = { result: 'VICTORY', cause: 'You walked out of the pass with the quest done.' };
  say(state, 'VICTORY: you walked out of the changed pass. R restarts this seed, N rolls a new one.');
}

function startDuel(state, beast) {
  state.mode = 'duel';
  state.duel = { beastId: beast.id, turn: 1 };
  say(state, `${beast.name} closes in. Read its intent, pick your price.`);
}

function enterRegion(state, n, fromWest) {
  state.region = n;
  const r = currentRegion(state);
  state.player.x = fromWest ? 0 : MAP_W - 1;
  state.player.y = fromWest ? r.entryY : r.exitY;
  state.route.push(n);
  state.maxRegion = Math.max(state.maxRegion, n);
  state.player.sta = Math.min(state.player.maxSta, state.player.sta + 1);
  state.notice = null;
  say(state, `REGION ${n}: ${r.name}.`);
}

/** Pick-ups and quest objects on the tile you just entered. */
function onEnterTile(state) {
  const p = state.player;
  for (const g of state.gearItems) {
    if (!g.taken && g.region === state.region && g.x === p.x && g.y === p.y) {
      g.taken = true;
      p.gear.push(g.id);
      state.verbIndex = p.gear.length - 1;
      const gate = GATES[GEAR[g.id].gate];
      say(state, `Found ${GEAR[g.id].name}: opens the ${gate.name}; duel verb ${GEAR[g.id].verb.toUpperCase()}.`);
    }
  }
  const t = tileAt(currentRegion(state), p.x, p.y);
  if (t.t === 'relic' && state.quest.type === 'relic' && !state.quest.done) completeQuest(state);
  if (t.t === 'alt') {
    const gate = currentRegion(state).gate;
    p.hp -= gate.altHp;
    p.sta = Math.max(0, p.sta - gate.altSta);
    state.gatesAlt++;
    say(state, `ALT ${gate.alt}: paid ${altPriceText(gate)}.`);
    if (p.hp <= 0) die(state, `fell on the ${gate.alt} in REGION ${state.region}`);
  }
  if (t.t === 'gate') {
    state.gatesGear++;
    say(state, `${GEAR[currentRegion(state).gate.need].name} used: through the ${currentRegion(state).gate.name} for free.`);
  }
}

/** One step west/east/north/south. Ice without CRAMPONS slides you one tile further. */
export function move(state, dx, dy) {
  if (state.mode !== 'explore') return false;
  const p = state.player;
  const r = currentRegion(state);
  const nx = p.x + dx;
  const ny = p.y + dy;
  state.notice = null;
  // Region exits.
  if (nx >= MAP_W && p.y === r.exitY) {
    if (state.region < REGION_COUNT) {
      enterRegion(state, state.region + 1, true);
      endTurn(state);
      return true;
    }
    say(state, 'The summit. No trail goes further east.');
    return false;
  }
  if (nx < 0 && p.y === r.entryY) {
    if (state.region > 1) {
      enterRegion(state, state.region - 1, false);
      endTurn(state);
      return true;
    }
    if (state.returning) {
      state.turns++;
      win(state);
      return true;
    }
    say(state, 'The trailhead. Your quest lies east.');
    return false;
  }
  const t = tileAt(r, nx, ny);
  if (!t) return false;
  const beast = aliveBeasts(state).find((b) => b.x === nx && b.y === ny);
  if (beast) {
    if (beast.dazed > 0) return false;
    startDuel(state, beast);
    return true;
  }
  if (t.t === 'totem' && state.quest.type === 'curse' && !state.quest.done) {
    state.quest.hits++;
    p.hp -= TOTEM_BITE;
    state.turns++;
    const need = totemHitsNeeded(p);
    if (p.hp <= 0) {
      die(state, 'the curse drank the last of your blood at the totem');
      return true;
    }
    if (state.quest.hits >= need) completeQuest(state);
    else say(state, `You strike the totem (${state.quest.hits}/${need}). The curse bites: -${TOTEM_BITE} HP.`);
    endTurn(state);
    return true;
  }
  if (t.t === 'gate' && !playerCanEnter(r, nx, ny, p.gear)) {
    const g = r.gate;
    state.notice = { type: 'gate' };
    say(state, `NEED ${GEAR[g.need].name}. ALT ${g.alt}: ${altPriceText(g)} (orange ! on the map).`);
    return false;
  }
  if (!playerCanEnter(r, nx, ny, p.gear)) return false;
  p.x = nx;
  p.y = ny;
  if (t.t === 'scree' && p.sta > 0 && !p.gear.includes('crampons')) p.sta -= 1;
  if (t.t === 'ice' && !p.gear.includes('crampons')) {
    const sx = nx + dx;
    const sy = ny + dy;
    const st = tileAt(r, sx, sy);
    if (st && playerCanEnter(r, sx, sy, p.gear) && st.t !== 'alt' && st.t !== 'gate' && !aliveBeasts(state).some((b) => b.x === sx && b.y === sy)) {
      onEnterTile(state);
      p.x = sx;
      p.y = sy;
      say(state, 'ICE: you slide a tile further. CRAMPONS would hold you.');
    }
  }
  state.turns++;
  onEnterTile(state);
  if (state.mode === 'over') return true;
  endTurn(state);
  return true;
}

/** "." waits: +2 STA, and +1 HP when no beast is within 4 tiles. */
export function wait(state) {
  if (state.mode !== 'explore') return false;
  const p = state.player;
  p.sta = Math.min(p.maxSta, p.sta + 2);
  const safe = !aliveBeasts(state).some((b) => cheb(b, p) <= 4 && b.dazed === 0);
  if (safe) p.hp = Math.min(p.maxHp, p.hp + 1);
  state.turns++;
  say(state, safe ? 'You rest: +2 STA, +1 HP.' : 'You catch your breath: +2 STA.');
  endTurn(state);
  return true;
}

/** Beasts within range step toward you; one that ends beside you starts a duel. */
function endTurn(state) {
  if (state.mode !== 'explore') return;
  const p = state.player;
  if (state.turns % 3 === 0) p.sta = Math.min(p.maxSta, p.sta + 1);
  const r = currentRegion(state);
  const alive = aliveBeasts(state);
  for (const b of alive) {
    if (b.dazed > 0) {
      b.dazed--;
      continue;
    }
    const d = cheb(b, p);
    if (d <= 1 || d > CHASE_RANGE) continue;
    let best = null;
    let bestD = d;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = b.x + dx;
      const y = b.y + dy;
      if (!beastCanEnter(r, x, y)) continue;
      if ((x === p.x && y === p.y) || alive.some((o) => o !== b && o.x === x && o.y === y)) continue;
      const nd = cheb({ x, y }, p) + (Math.abs(x - p.x) + Math.abs(y - p.y)) * 0.01;
      if (nd < bestD) {
        bestD = nd;
        best = { x, y };
      }
    }
    if (best && !(b.quest && state.quest.type === 'relic' && cheb(best, state.quest) > 2)) {
      b.x = best.x;
      b.y = best.y;
    }
  }
  const near = alive.filter((b) => b.dazed === 0 && cheb(b, p) <= 1).sort((a, b) => a.id - b.id);
  if (near.length) startDuel(state, near[0]);
}

/** Row 4 swaps between the gear verbs you own (TAB). */
export function cycleVerb(state) {
  state.verbIndex = (state.verbIndex + 1) % Math.max(1, state.player.gear.length);
}

/** Plays duel row `slot` (0-3): resolveCard() prices it, applyOutcome() pays it. */
export function playCard(state, slot) {
  if (state.mode !== 'duel') return null;
  const ctx = duelContext(state);
  const id = slotCards(state.player, state.verbIndex)[slot];
  if (!id) return null;
  const o = resolveCard(ctx, id);
  if (!o.available) {
    say(state, `${o.name}: ${o.words[0]}.`);
    return o;
  }
  const beast = ctx.beast;
  applyOutcome(ctx, o);
  state.cardCounts = state.cardCounts || {};
  state.cardCounts[o.name] = (state.cardCounts[o.name] || 0) + 1;
  state.turns++;
  state.duel.turn++;
  state.lastOutcome = o;
  if (state.player.hp <= 0) {
    die(state, `${o.intent.toLowerCase()} of the ${beast.name} in REGION ${state.region}`);
    return o;
  }
  if (o.killed) {
    state.kills++;
    say(state, `${o.name}: the ${beast.name} ${o.fell ? 'falls off the edge (no loot)' : `is beaten (+${o.lootHp} HP loot)`}.`);
    if (beast.quest && state.quest.type === 'beast' && !state.quest.done) completeQuest(state);
  } else {
    say(state, `${o.name}: dealt ${o.deal}, took ${o.take}. ${o.words.slice(0, 2).join(', ')}.`);
  }
  if (state.mode === 'over') return o;
  if (o.endsDuel || o.killed) {
    if (state.mode === 'duel') state.mode = 'explore';
    state.duel = null;
  }
  return o;
}

/** The quest is done: the avalanche seals a trail, opens a new route and enrages the pass. */
export function completeQuest(state) {
  state.quest.done = true;
  state.returning = true;
  const sealed = sealTrail(state.world);
  const rng = makeRng(mixSeed(state.seed, 4242));
  const enraged = [];
  for (let n = 1; n <= state.quest.region; n++) {
    const r = state.world.regions[n - 1];
    const list = state.beasts[n - 1];
    for (const b of list) if (!b.dead && !b.quest) enrage(b);
    let alive = list.filter((b) => !b.dead && !b.quest).length;
    const kinds = kindsForBiome(r.biome);
    let tries = 0;
    while (alive < (n === 1 ? 1 : 2) && tries++ < 60) {
      const x = rng.range(3, MAP_W - 3);
      const y = rng.range(1, MAP_H - 2);
      const t = tileAt(r, x, y);
      if (!beastCanEnter(r, x, y) || t.t === 'trail' || list.some((b) => !b.dead && b.x === x && b.y === y)) continue;
      if (n === state.region && cheb({ x, y }, state.player) < 3) continue;
      if (Math.abs(r.trailRow[x] - y) > 2) continue;
      list.push(makeBeast(rng.pick(kinds), x, y, { enraged: true }));
      alive++;
    }
    for (const b of list) if (!b.dead && b.enraged) enraged.push({ region: n, name: b.name });
  }
  state.change = { sealed, enraged: enraged.length, enragedList: enraged };
  state.notice = { type: 'changed' };
  say(state, `${questDoneText(state.quest)}! An avalanche roars below. Reach the REGION 1 exit.`);
}

export function objectiveText(state) {
  if (state.returning) return 'RETURN: REACH THE REGION 1 EXIT (WEST)';
  return questTitle(state.quest);
}

/** The run report on the outcome screen. */
export function runReport(state) {
  const visited = new Set(state.route).size;
  return {
    seed: state.seed,
    quest: questTitle(state.quest),
    questDone: state.quest.done,
    result: state.outcome ? state.outcome.result : 'IN PROGRESS',
    cause: state.outcome ? state.outcome.cause : '',
    regions: visited,
    turns: state.turns,
    kills: state.kills,
    gear: state.player.gear.map((g) => GEAR[g].name),
    gatesGear: state.gatesGear,
    gatesAlt: state.gatesAlt,
    hp: state.player.hp,
    maxHp: state.player.maxHp,
    route: compressRoute(state.route),
    cards: Object.entries(state.cardCounts || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none',
  };
}

function compressRoute(route) {
  const out = [];
  for (const n of route) if (out[out.length - 1] !== n) out.push(n);
  return out.join('>');
}
