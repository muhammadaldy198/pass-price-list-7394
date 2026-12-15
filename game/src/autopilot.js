// autopilot.js: a scripted bot that plays a seed by the real rules: walks the trail, detours for gear, picks the best-priced card.
import { currentRegion, aliveBeasts, duelContext, move, wait, playCard } from './game.js';
import { playerCanEnter, tileAt, MAP_W } from './world.js';
import { resolveCard, cardValue, slotCards } from './combat.js';
import { gearVerbs } from './gear.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Shortest first step from the player to any goal cell; ALT cells only when no other way exists. */
function firstStep(state, goals, allowAlt) {
  const r = currentRegion(state);
  const p = state.player;
  const goalSet = new Set(goals.map((g) => `${g.x},${g.y}`));
  const prev = new Map([[`${p.x},${p.y}`, null]]);
  const queue = [{ x: p.x, y: p.y }];
  while (queue.length) {
    const c = queue.shift();
    const key = `${c.x},${c.y}`;
    if (goalSet.has(key)) {
      let k = key;
      let step = c;
      while (prev.get(k) && prev.get(k).key !== `${p.x},${p.y}`) {
        step = prev.get(k).cell;
        k = prev.get(k).key;
      }
      return { dx: step.x - p.x, dy: step.y - p.y, at: c };
    }
    for (const [dx, dy] of DIRS) {
      const x = c.x + dx;
      const y = c.y + dy;
      const k = `${x},${y}`;
      if (prev.has(k)) continue;
      const t = tileAt(r, x, y);
      if (!t || !playerCanEnter(r, x, y, p.gear)) continue;
      if (t.t === 'alt' && !allowAlt) continue;
      prev.set(k, { key, cell: { x, y } });
      queue.push({ x, y });
    }
  }
  return null;
}

function pathTo(state, goals) {
  return firstStep(state, goals, false) || firstStep(state, goals, true);
}

/** Best card by price, trying every owned gear verb in row 4. */
function chooseCard(state) {
  const ctx = duelContext(state);
  const verbs = gearVerbs(state.player);
  let best = { v: -Infinity, slot: 1, verb: state.verbIndex };
  for (let vi = 0; vi < verbs.length; vi++) {
    slotCards(state.player, vi).forEach((id, slot) => {
      if (slot < 3 && vi > 0) return;
      const o = resolveCard(ctx, id);
      // The autopilot also values damage for the turns it saves later.
      const v = cardValue(o, ctx) + 0.8 * o.deal - (o.endsDuel && !o.killed && !o.vanish ? 1 : 0);
      if (v > best.v) best = { v, slot, verb: vi };
    });
  }
  return best;
}

/** One autopilot turn. Returns false when the run is over or the bot is stuck. */
export function autoStep(state) {
  if (state.mode === 'over') return false;
  if (state.mode === 'duel') {
    const c = chooseCard(state);
    state.verbIndex = c.verb;
    playCard(state, c.slot);
    return true;
  }
  const p = state.player;
  const r = currentRegion(state);
  const near = aliveBeasts(state).some((b) => b.dazed === 0 && Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) <= 4);
  if (!near && (p.hp < p.maxHp * 0.7 || p.sta < 6) && (state.autoRests = (state.autoRests || 0) + 1) < 400) {
    return wait(state);
  }
  if (near && p.sta < 3) return wait(state);
  // Goals in priority order: gear in this region, the quest target, then the exit.
  if (!state.returning) {
    const skip = state.autoSkip || [];
    const gear = state.gearItems.filter((g) => !g.taken && g.region === state.region && !skip.includes(g.id));
    for (const g of gear) {
      const s = pathTo(state, [g]);
      if (s) return move(state, s.dx, s.dy);
    }
    if (state.region === state.quest.region) {
      const q = state.quest;
      if (q.type === 'relic') {
        const s = pathTo(state, [{ x: q.x, y: q.y }]);
        if (s) return move(state, s.dx, s.dy);
      } else if (q.type === 'curse') {
        for (const [dx, dy] of DIRS) if (p.x + dx === q.x && p.y + dy === q.y) return move(state, dx, dy);
        const goals = DIRS.map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).filter((g) => playerCanEnter(r, g.x, g.y, p.gear));
        const s = pathTo(state, goals);
        if (s) return move(state, s.dx, s.dy);
      } else {
        const maw = aliveBeasts(state).find((b) => b.quest);
        if (maw) {
          for (const [dx, dy] of DIRS) if (p.x + dx === maw.x && p.y + dy === maw.y) return move(state, dx, dy);
          const goals = DIRS.map(([dx, dy]) => ({ x: maw.x + dx, y: maw.y + dy })).filter((g) => playerCanEnter(r, g.x, g.y, p.gear));
          const s = pathTo(state, goals);
          if (s) return move(state, s.dx, s.dy);
        }
      }
    }
    if (p.x === MAP_W - 1 && p.y === r.exitY) return move(state, 1, 0);
    const s = pathTo(state, [{ x: MAP_W - 1, y: r.exitY }]);
    if (s) return move(state, s.dx, s.dy);
  } else {
    if (p.x === 0 && p.y === r.entryY) return move(state, -1, 0);
    const s = pathTo(state, [{ x: 0, y: r.entryY }]);
    if (s) return move(state, s.dx, s.dy);
  }
  return wait(state);
}

/** Plays until the run ends, `until(state)` is true, or the turn budget runs out. */
export function autoRun(state, until = () => false, budget = 6000) {
  let steps = 0;
  while (steps++ < budget && state.mode !== 'over' && !until(state)) {
    if (!autoStep(state)) break;
  }
  return state;
}

/** Walks to one cell of the current region, fighting any duel on the way with the best-priced card. */
export function autoWalk(state, goal, budget = 200) {
  for (let i = 0; i < budget && state.mode !== 'over'; i++) {
    if (state.mode === 'duel') {
      autoStep(state);
      continue;
    }
    if (state.player.x === goal.x && state.player.y === goal.y) return true;
    const s = pathTo(state, [goal]);
    if (!s) return false;
    move(state, s.dx, s.dy);
  }
  return state.player.x === goal.x && state.player.y === goal.y;
}
