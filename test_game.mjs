// test_game.mjs: checks the rules in Node (no browser): determinism, the pass, gates, forecasts, card balance, return, death, a full bot run.
import assert from 'node:assert/strict';
import { generateWorld, reachable, playerCanEnter, tileAt, setTile, MAP_W, REGION_COUNT } from './game/src/world.js';
import { GATES, GEAR_ORDER } from './game/src/gear.js';
import { clueRegion } from './game/src/quest.js';
import { KINDS, makeBeast } from './game/src/beasts.js';
import { CARDS, resolveCard, applyOutcome, cardValue, slotCards } from './game/src/combat.js';
import { newGame, completeQuest, duelForecast, playCard, currentRegion, aliveBeasts, move } from './game/src/game.js';
import { autoRun } from './game/src/autopilot.js';
import { mixSeed, makeRng } from './game/src/rng.js';

const ALL_GEAR = [...GEAR_ORDER];
const pass = (msg) => console.log(`PASS ${msg}`);
const entry = (r) => ({ x: 0, y: r.entryY });
const exit = (r) => ({ x: MAP_W - 1, y: r.exitY });

// 1. Determinism.
{
  for (const seed of [1844, 7, 99999]) {
    assert.equal(JSON.stringify(generateWorld(seed)), JSON.stringify(generateWorld(seed)));
    const a = autoRun(newGame(seed));
    const b = autoRun(newGame(seed));
    assert.equal(a.turns, b.turns);
    assert.equal(a.player.hp, b.player.hp);
    assert.equal(a.route.join(), b.route.join());
  }
  assert.notEqual(JSON.stringify(generateWorld(1)), JSON.stringify(generateWorld(2)));
  pass('determinism: same seed gives the same pass and the same bot run (3 seeds), different seeds differ');
}

// 2. 200 seeds: the pass is a connected chain of nine, one quest in 7-9 with a true clue, gear before its gate, an ALT at every gate.
{
  let gates = 0;
  let gearChecked = 0;
  const questTypes = { relic: 0, curse: 0, beast: 0 };
  for (let seed = 1; seed <= 200; seed++) {
    const w = generateWorld(seed);
    assert.equal(w.regions.length, REGION_COUNT);
    for (let i = 0; i < REGION_COUNT; i++) {
      const r = w.regions[i];
      if (i < REGION_COUNT - 1) assert.equal(r.exitY, w.regions[i + 1].entryY, `seed ${seed}: region ${i + 1} exit meets region ${i + 2} entry`);
      assert.ok(reachable(r, entry(r), exit(r), (x, y) => playerCanEnter(r, x, y, ALL_GEAR)), `seed ${seed}: region ${i + 1} crossable`);
      if (r.gate) {
        gates++;
        const noGear = (x, y) => playerCanEnter(r, x, y, []);
        assert.ok(!playerCanEnter(r, r.gateX, r.gateY, []), 'gate closed without gear');
        assert.ok(reachable(r, entry(r), exit(r), noGear), `seed ${seed}: ALT route crosses region ${r.index} without gear`);
        assert.equal(tileAt(r, r.altX, r.altY).t, 'alt');
        const g = w.gear.find((it) => it.id === r.gate.need);
        assert.ok(g && g.region < r.index, `seed ${seed}: ${r.gate.need} lies before its gate`);
        const gr = w.regions[g.region - 1];
        assert.ok(reachable(gr, entry(gr), { x: g.x, y: g.y }, (x, y) => playerCanEnter(gr, x, y, [])), `seed ${seed}: ${g.id} reachable with no gear`);
        gearChecked++;
      }
    }
    assert.equal(w.regions[0].biome, 'meadow');
    assert.equal(w.regions[8].biome, 'summit');
    const q = w.quest;
    assert.ok(q.region >= 7 && q.region <= 9);
    assert.ok(['relic', 'curse', 'beast'].includes(q.type));
    questTypes[q.type]++;
    assert.equal(clueRegion(q.clue), q.region, `seed ${seed}: clue names the true region`);
    assert.ok(q.clue.includes(w.regions[q.region - 1].name));
    const questBeasts = w.regions.flatMap((r) => r.spawns.filter((s) => s.quest));
    assert.equal(questBeasts.length, q.type === 'curse' ? 0 : 1, 'exactly one quest target');
    const qr = w.regions[q.region - 1];
    const goals = q.type === 'curse' ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })) : [{ x: q.x, y: q.y }];
    assert.ok(goals.some((gl) => reachable(qr, entry(qr), gl, (x, y) => playerCanEnter(qr, x, y, ALL_GEAR) || (x === q.x && y === q.y))), `seed ${seed}: quest target reachable`);
  }
  pass(`200 seeds: 9 chained regions each crossable; ${gates} gates each with an ALT route and its gear in an earlier, reachable region (${gearChecked} checked)`);
  pass(`200 seeds: exactly one quest in region 7-9 with a true clue (relic ${questTypes.relic}, curse ${questTypes.curse}, beast ${questTypes.beast})`);
}

// Duel sampler: real regions, every beast kind, every terrain behind the beast and under you.
function sampleDuels(count, cb) {
  const rng = makeRng(mixSeed(31337));
  const behindTypes = ['slope', 'ice', 'scree', 'brush', 'drop', 'rock'];
  const underTypes = ['trail', 'ice', 'brush', 'scree'];
  const kinds = Object.keys(KINDS);
  let n = 0;
  for (let i = 0; n < count && i < count * 4; i++) {
    const w = generateWorld(1 + rng.int(500));
    const r = w.regions[1 + rng.int(8)];
    const [px, py] = r.trail[3 + rng.int(r.trail.length - 6)];
    const [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    const bx = px + dx;
    const by = py + dy;
    if (!tileAt(r, bx, by) || !tileAt(r, bx + dx, by + dy)) continue;
    if (['gate', 'wall', 'alt'].includes(tileAt(r, bx, by).t) || ['gate', 'wall', 'alt'].includes(tileAt(r, bx + dx, by + dy).t)) continue;
    setTile(r, bx, by, 'slope');
    setTile(r, bx + dx, by + dy, rng.pick(behindTypes));
    setTile(r, px, py, rng.pick(underTypes));
    const beast = makeBeast(rng.pick(kinds), bx, by, { phase: rng.int(3), enraged: rng.chance(0.3) });
    beast.hp = 1 + rng.int(beast.maxHp);
    const gear = rng.shuffle(ALL_GEAR).slice(0, rng.int(6));
    const player = { x: px, y: py, hp: 3 + rng.int(28), maxHp: 30, sta: rng.int(11), maxSta: 10, gear };
    cb({ player, beast, region: r, others: [], dark: false });
    n++;
  }
  return n;
}

// 3. Forecast == resolver: the number shown is the number paid.
{
  let combos = 0;
  const n = sampleDuels(3000, (ctx) => {
    for (const id of Object.keys(CARDS)) {
      const o = resolveCard(ctx, id);
      const c2 = { ...ctx, player: structuredClone(ctx.player), beast: structuredClone(ctx.beast) };
      applyOutcome(c2, o);
      if (!o.available) {
        assert.equal(c2.player.hp, ctx.player.hp);
        continue;
      }
      assert.equal(c2.player.hp, Math.min(ctx.player.maxHp, ctx.player.hp - o.take + o.lootHp), `${id} HP`);
      assert.equal(ctx.beast.hp - c2.beast.hp, o.killed ? ctx.beast.hp : o.deal - o.heal, `${id} beast HP`);
      assert.equal(c2.player.sta, Math.max(0, Math.min(10, ctx.player.sta + o.sta - o.drain)), `${id} STA`);
      assert.ok(o.take >= 0 && o.deal >= 0);
      combos++;
    }
  });
  // And through the real game loop: the panel rows equal what playCard() then does.
  let played = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = newGame(seed);
    autoRun(s, (st) => st.mode === 'duel', 3000);
    if (s.mode !== 'duel') continue;
    for (let slot = 0; slot < 4; slot++) {
      const t = structuredClone(s);
      const rows = duelForecast(t);
      const hp0 = t.player.hp;
      const o = playCard(t, slot);
      if (!o.available) continue;
      assert.equal(rows[slot].take, o.take);
      assert.equal(rows[slot].deal, o.deal);
      assert.equal(Math.max(0, hp0 - rows[slot].take + rows[slot].lootHp), Math.max(0, t.player.hp));
      played++;
    }
  }
  pass(`forecast == resolver: ${combos} beast x card x terrain outcomes over ${n} sampled duels, ${played} game-loop plays match their panel row`);
}

// 4. No dominant card: each of the four rows is strictly the best-priced card somewhere.
{
  const best = [0, 0, 0, 0];
  const byVerb = {};
  sampleDuels(4000, (ctx) => {
    const ids = slotCards(ctx.player, ctx.player.gear.length ? Math.floor(ctx.beast.hp) % ctx.player.gear.length : 0);
    const vals = ids.map((id) => cardValue(resolveCard(ctx, id), ctx));
    const top = Math.max(...vals);
    const winners = vals.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
    if (winners.length === 1 && Number.isFinite(top)) {
      best[winners[0]]++;
      byVerb[ids[winners[0]]] = (byVerb[ids[winners[0]]] || 0) + 1;
    }
  });
  for (let i = 0; i < 4; i++) assert.ok(best[i] > 0, `row ${i + 1} is best somewhere`);
  pass(`no dominant card: strict best by priced HP swing: CUT ${best[0]}, BRACE-STEP ${best[1]}, SHOVE ${best[2]}, ROW 4 ${best[3]} (${Object.entries(byVerb).map(([k, v]) => `${k} ${v}`).join(', ')})`);
}

// 5. Return phase: a trail sealed, a new route opened, beasts enraged, the pass still crossable.
{
  let checked = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = newGame(seed);
    completeQuest(s);
    const sr = s.world.regions[s.change.sealed.region - 1];
    const flat = sr.tiles.flat();
    assert.ok(flat.some((t) => t.t === 'sealed') && flat.some((t) => t.t === 'newroute'));
    assert.ok(reachable(sr, entry(sr), exit(sr), (x, y) => playerCanEnter(sr, x, y, ALL_GEAR)), `seed ${seed}: sealed region still crossable by the new route`);
    assert.ok(!reachable(sr, entry(sr), exit(sr), (x, y) => playerCanEnter(sr, x, y, ALL_GEAR) && sr.tiles[y][x].t !== 'newroute'), `seed ${seed}: old trail really sealed`);
    assert.ok(s.change.enraged > 0 && s.beasts.flat().some((b) => b.enraged && b.cycle[0].name === 'FRENZY'));
    assert.ok(s.returning && s.quest.done);
    checked++;
  }
  pass(`return phase: ${checked} seeds seal a trail, open a new route (old way blocked, new way crosses) and enrage beasts with FRENZY`);
}

// 6. Death ends the run with its outcome.
{
  const s = newGame(1844);
  const r = currentRegion(s);
  const b = aliveBeasts(s)[0];
  s.player.x = b.x - 1 >= 0 && playerCanEnter(r, b.x - 1, b.y, []) ? b.x - 1 : b.x;
  s.player.y = s.player.x === b.x ? b.y + 1 : b.y;
  s.player.hp = 1;
  b.hp = 99;
  b.maxHp = 99;
  move(s, Math.sign(b.x - s.player.x), Math.sign(b.y - s.player.y));
  assert.equal(s.mode, 'duel');
  playCard(s, 0);
  assert.equal(s.mode, 'over');
  assert.equal(s.outcome.result, 'DEATH');
  assert.ok(s.outcome.cause.length > 0);
  assert.equal(move(s, 1, 0), false, 'no moves after death');
  pass(`death ends the run: mode over, outcome DEATH (${s.outcome.cause})`);
}

// 7. A scripted bot plays seed 1844 to the end by the real rules.
{
  const s = autoRun(newGame(1844));
  assert.equal(s.outcome.result, 'VICTORY');
  assert.ok(s.quest.done);
  let wins = 0;
  for (let seed = 1; seed <= 100; seed++) if (autoRun(newGame(seed)).outcome?.result === 'VICTORY') wins++;
  pass(`bot wins seed 1844 in ${s.turns} turns (HP ${s.player.hp}/30, ${s.kills} kills, route ${s.route.join('>')}); bot wins ${wins}/100 other seeds`);
}

void GATES;
