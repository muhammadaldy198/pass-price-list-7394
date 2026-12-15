// shots.js: stages the four screenshot states (?shot=1..4) by playing the real rules on the seed with the autopilot.
import { newGame, currentRegion, aliveBeasts, move, playCard } from './game.js';
import { autoRun, autoWalk } from './autopilot.js';
import { tileAt, beastCanEnter, MAP_W } from './world.js';

export function stageShot(n, seed) {
  if (n === 1) return stageDuel(seed);
  if (n === 2) return stageGate(seed);
  if (n === 3) return stageReturn(seed);
  return stageOutcome(seed);
}

/**
 * Shot 1: an ORDINARY duel mid-pass (region 5). The autopilot walks there; then the heaviest
 * beast meets you on the trail with loose ground behind it, and one real ANCHOR turn is played.
 */
function stageDuel(seed) {
  const s = newGame(seed);
  autoRun(s, (st) => st.region === 5 && st.mode === 'explore');
  const r = currentRegion(s);
  const beasts = aliveBeasts(s).filter((b) => !b.quest);
  const beast = beasts.sort((a, b) => Math.max(...b.cycle.map((c) => c.dmg)) - Math.max(...a.cycle.map((c) => c.dmg)))[0];
  const spot = findDuelSpot(s, r, beast);
  if (!beast || !spot) return s;
  beast.x = spot.bx;
  beast.y = spot.by;
  const heavy = beast.cycle.reduce((bi, c, i, arr) => (c.dmg > arr[bi].dmg ? i : bi), 0);
  beast.phase = (heavy - 1 + beast.cycle.length) % beast.cycle.length;
  s.player.x = spot.px;
  s.player.y = spot.py;
  move(s, spot.dx, spot.dy);
  const axe = s.player.gear.indexOf('axe');
  if (axe >= 0) s.verbIndex = axe;
  if (s.mode === 'duel') playCard(s, axe >= 0 ? 3 : 1);
  return s;
}

/** A trail tile with the beast one step away and scree or ice behind the beast, so SHOVE has terrain to use. */
function findDuelSpot(s, r, beast) {
  const others = aliveBeasts(s).filter((b) => b !== beast);
  const free = (x, y) => !others.some((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) <= 1);
  let best = null;
  for (const [x, y] of r.trail) {
    if (x < 3 || x > MAP_W - 4) continue;
    if (r.gate && Math.abs(x - r.gateX) <= 1) continue;
    for (const [dx, dy] of [[1, 0], [0, -1], [0, 1]]) {
      const bx = x + dx;
      const by = y + dy;
      const back = tileAt(r, bx + dx, by + dy);
      if (!beastCanEnter(r, bx, by) || !back) continue;
      if (!free(bx, by) || !free(x, y)) continue;
      const score = (back.t === 'scree' ? 10 : back.t === 'ice' ? 8 : 0) + (tileAt(r, bx, by).t === 'trail' ? 2 : 0) + (dx === 1 ? 1 : 0);
      if (!best || score > best.score) best = { px: x, py: y, bx, by, dx, dy, score };
    }
  }
  return best;
}

/** Shot 2: the CRAMPONS gate, reached by a run that skipped the crampons detour. */
function stageGate(seed) {
  const s = newGame(seed);
  const gr = s.world.regions.find((r) => r.gate && r.gate.need === 'crampons');
  s.autoSkip = ['crampons'];
  autoRun(s, (st) => st.region === gr.index && st.mode === 'explore');
  autoWalk(s, { x: gr.gateX - 1, y: gr.gateY });
  if (s.mode === 'explore') move(s, 1, 0);
  return s;
}

/** Shot 3: the return journey, stopped beside the avalanche debris. */
function stageReturn(seed) {
  const s = newGame(seed);
  autoRun(s, (st) => st.returning && st.region === st.change.sealed.region && st.mode === 'explore' && st.player.x <= st.change.sealed.x + 3);
  return s;
}

/** Shot 4: the whole seed played to its end by the autopilot. */
function stageOutcome(seed) {
  const s = newGame(seed);
  autoRun(s);
  return s;
}
