// world.js: builds the seeded pass: nine chained regions of dense ASCII terrain, a winding trail, gates, gear and beast spawns.
import { makeRng, mixSeed } from './rng.js';
import { GATES, GEAR, gateForBiome } from './gear.js';
import { kindsForBiome } from './beasts.js';
import { planQuest, clueText, planAvalanche } from './quest.js';

export const MAP_W = 16;
export const MAP_H = 11;
export const REGION_COUNT = 9;

export const MIDDLE_BIOMES = ['pinewood', 'scree', 'glacier', 'cave', 'ridge', 'pools', 'ashfield'];

/** Each biome: label, short strip label and the weighted terrain mix that fills every cell. */
export const BIOMES = {
  meadow: { label: 'MEADOW', short: 'MEADOW', mix: [['grass', 4], ['brush', 3], ['slope', 3], ['pine', 1], ['rock', 1]] },
  pinewood: { label: 'PINEWOOD', short: 'PINES', mix: [['pine', 4], ['brush', 2], ['slope', 3], ['rock', 1]] },
  scree: { label: 'SCREE FIELD', short: 'SCREE', mix: [['scree', 5], ['slope', 2], ['rock', 2]] },
  glacier: { label: 'GLACIER', short: 'GLACIER', mix: [['ice', 5], ['snow', 3], ['rock', 1]] },
  cave: { label: 'DARK CAVE', short: 'CAVE', mix: [['slope', 4], ['rock', 4], ['scree', 1]] },
  ridge: { label: 'KNIFE RIDGE', short: 'RIDGE', mix: [['slope', 3], ['rock', 2], ['scree', 2], ['brush', 1]] },
  pools: { label: 'SPRING POOLS', short: 'POOLS', mix: [['spring', 3], ['brush', 3], ['grass', 2], ['slope', 2]] },
  ashfield: { label: 'ASHFIELD', short: 'ASH', mix: [['ash', 5], ['scree', 2], ['rock', 2]] },
  summit: { label: 'SUMMIT', short: 'SUMMIT', mix: [['snow', 4], ['ice', 3], ['rock', 2]] },
};

const PREFIXES = ['KESSA', 'VARN', 'HOLLOW', 'GREY', 'RAVEN', 'BITTER', 'LONG', 'STILL', 'IRON', 'WHITE', 'SORROW', 'HIGH', 'ELDER', 'COLD'];

const PLAYER_PASS = new Set(['trail', 'slope', 'grass', 'brush', 'ice', 'scree', 'ash', 'snow', 'altpath', 'alt', 'newroute', 'relic']);
const BEAST_PASS = new Set(['trail', 'slope', 'grass', 'brush', 'ice', 'scree', 'ash', 'snow', 'altpath', 'newroute', 'relic']);

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return region.tiles[y][x];
}

/** The gate cell lets the player through only with the gear it needs; everything else is a fixed table. */
export function playerCanEnter(region, x, y, gear) {
  const t = tileAt(region, x, y);
  if (!t) return false;
  if (t.t === 'gate') return gear.includes(region.gate.need);
  return PLAYER_PASS.has(t.t);
}

export function beastCanEnter(region, x, y) {
  const t = tileAt(region, x, y);
  return !!t && BEAST_PASS.has(t.t);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Smooth value noise on a coarse grid, so terrain comes in clumps and heights roll. */
function noiseField(rng, cell) {
  const gw = Math.ceil(MAP_W / cell) + 2;
  const gh = Math.ceil(MAP_H / cell) + 2;
  const g = [];
  for (let i = 0; i < gw * gh; i++) g.push(rng.next());
  return (x, y) => {
    const fx = x / cell;
    const fy = y / cell;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const at = (a, b) => g[b * gw + a];
    const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx;
    const bot = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}

/** The winding trail, west exit to east exit; listed columns get no vertical wiggle (gate and avalanche columns). */
function carveTrail(rng, entryY, exitY, straight) {
  const cells = [];
  let y = entryY;
  for (let x = 0; x < MAP_W; x++) {
    cells.push([x, y]);
    if (x === MAP_W - 1) {
      while (y !== exitY) {
        y += Math.sign(exitY - y);
        cells.push([x, y]);
      }
      break;
    }
    const late = x >= MAP_W - 5;
    if (x >= 1 && !straight.has(x) && (rng.chance(0.5) || (late && y !== exitY))) {
      let target = late ? exitY : clamp(y + rng.range(-3, 3), 2, MAP_H - 3);
      if (late) target = y + Math.sign(exitY - y) * Math.min(2, Math.abs(exitY - y));
      while (y !== target) {
        y += Math.sign(target - y);
        cells.push([x, y]);
      }
    }
  }
  return cells;
}

/** The glyph a cell shows: contour marks by height band for open slopes, fixed marks for everything else. */
export function glyphFor(type, h, slopeDir, gate) {
  switch (type) {
    case 'slope':
    case 'snow': {
      const band = clamp(Math.floor(h * 5), 0, 4);
      if (band === 0) return '.';
      if (band === 1) return ':';
      if (band === 2) return slopeDir >= 0 ? '/' : '\\';
      if (band === 3) return '^';
      return 'A';
    }
    case 'grass': return ',';
    case 'brush': return '"';
    case 'pine': return 'T';
    case 'rock': return '#';
    case 'ice': return '=';
    case 'scree': return '%';
    case 'spring': return '~';
    case 'drop': return 'v';
    case 'ash': return ';';
    case 'trail': return '.';
    case 'wall': return gate ? gate.wall : '#';
    case 'gate': return gate ? GEAR[gate.need].glyph : '+';
    case 'alt': return '!';
    case 'altpath': return ':';
    case 'newroute': return '^';
    case 'sealed': return '#';
    case 'relic': return '*';
    case 'totem': return 'Y';
    default: return '?';
  }
}

export function setTile(region, x, y, type) {
  const t = region.tiles[y][x];
  t.t = type;
  t.g = glyphFor(type, t.h, t.sd, region.gate);
}

function buildRegion(seed, index, biome, name, entryY, exitY) {
  const rng = makeRng(mixSeed(seed, 100 + index));
  const def = BIOMES[biome];
  const gate = index >= 2 && index <= 8 ? gateForBiome(biome) : null;
  const gateX = gate ? rng.range(6, 10) : -1;
  let sealCol = gateX >= 0 ? (gateX <= 8 ? gateX + 4 : gateX - 4) : rng.range(4, 11);
  sealCol = clamp(sealCol, 3, 12);
  const straight = new Set([sealCol - 1, sealCol, sealCol + 1]);
  if (gate) for (const c of [gateX - 1, gateX, gateX + 1]) straight.add(c);

  // Heights: the slope climbs toward the top of the map and toward the summit regions.
  const n1 = noiseField(rng, 4);
  const n2 = noiseField(rng, 3);
  const heights = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const h = 0.5 * (1 - y / (MAP_H - 1)) + 0.22 * ((index - 1) / 8) + 0.34 * n1(x, y) - 0.06;
      row.push(clamp(h, 0, 0.999));
    }
    heights.push(row);
  }
  // Terrain types: weighted draw, then clumped by copying neighbours.
  let types = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) row.push(n2(x, y) > 0.72 && biome !== 'glacier' ? 'rock' : rng.weighted(def.mix));
    types.push(row);
  }
  for (let pass = 0; pass < 2; pass++) {
    const next = types.map((r) => r.slice());
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (!rng.chance(0.45)) continue;
        const [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        const nx = clamp(x + dx, 0, MAP_W - 1);
        const ny = clamp(y + dy, 0, MAP_H - 1);
        next[y][x] = types[ny][nx];
      }
    }
    types = next;
  }
  if (biome === 'ridge' || biome === 'summit') {
    for (let x = 0; x < MAP_W; x++) {
      if (rng.chance(0.8)) types[0][x] = 'drop';
      if (biome === 'ridge' && rng.chance(0.8)) types[MAP_H - 1][x] = 'drop';
    }
  }
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const sd = (heights[y][Math.min(MAP_W - 1, x + 1)] - heights[y][Math.max(0, x - 1)]) >= 0 ? 1 : -1;
      row.push({ t: types[y][x], g: '?', h: heights[y][x], sd });
    }
    tiles.push(row);
  }
  const region = {
    index, biome, name, short: def.short, tiles, entryY, exitY, trail: [], gate: null,
    gateX: -1, gateY: -1, altX: -1, altY: -1, sealCol, spawns: [], dark: biome === 'cave',
  };
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) setTile(region, x, y, tiles[y][x].t);

  const trail = carveTrail(rng, entryY, exitY, straight);
  region.trail = trail;
  region.trailRow = new Array(MAP_W).fill(-1);
  for (const [x, y] of trail) {
    setTile(region, x, y, 'trail');
    if (region.trailRow[x] < 0) region.trailRow[x] = y;
  }
  // The trail's shoulders: terrain the duels can use (ice to slide on, scree to tumble down, brush for cover).
  const shoulder = { glacier: 'ice', scree: 'scree', pools: 'brush', ashfield: 'scree', ridge: 'scree', pinewood: 'brush', meadow: 'brush', summit: 'ice', cave: 'scree' }[biome];
  for (const [x, y] of trail) {
    for (const dy of [-1, 1]) {
      const t = tileAt(region, x, y + dy);
      if (t && t.t !== 'trail' && t.t !== 'drop' && rng.chance(0.35)) setTile(region, x, y + dy, shoulder);
    }
  }
  if (gate) {
    region.gate = gate;
    const ty = region.trailRow[gateX];
    let side = rng.chance(0.5) ? -1 : 1;
    let ay = ty + side * 3;
    if (ay < 1 || ay > MAP_H - 2) {
      side = -side;
      ay = ty + side * 3;
    }
    ay = clamp(ay, 1, MAP_H - 2);
    region.gateX = gateX;
    region.gateY = ty;
    region.altX = gateX;
    region.altY = ay;
    for (let y = 0; y < MAP_H; y++) setTile(region, gateX, y, y === ty ? 'gate' : y === ay ? 'alt' : 'wall');
    for (const cx of [gateX - 1, gateX + 1]) {
      for (let y = ty + side; y !== ay + side; y += side) {
        if (tileAt(region, cx, y).t !== 'trail') setTile(region, cx, y, 'altpath');
      }
    }
  }
  return { region, rng };
}

/** Clears a short spur from the trail to (x, y) so a side pocket is always reachable. */
function carveSpur(region, tx, ty, x, y) {
  const step = Math.sign(y - ty);
  for (let yy = ty + step; yy !== y + step; yy += step) {
    const t = region.tiles[yy][tx];
    if (!PLAYER_PASS.has(t.t) || t.t === 'altpath' || t.t === 'alt') setTile(region, tx, yy, 'slope');
  }
  if (x !== tx) {
    const t = region.tiles[y][x];
    if (!PLAYER_PASS.has(t.t)) setTile(region, x, y, 'slope');
  }
}

function blockedCols(region) {
  const s = new Set([0, 1, MAP_W - 1, MAP_W - 2, region.sealCol - 1, region.sealCol, region.sealCol + 1]);
  if (region.gate) for (let c = region.gateX - 1; c <= region.gateX + 1; c++) s.add(c);
  return s;
}

/** A side pocket off the trail (2-3 rows away) in the given column range; used for gear and relics. */
function pocket(region, rng, xlo, xhi, taken) {
  const blocked = blockedCols(region);
  for (let tries = 0; tries < 80; tries++) {
    const tx = rng.range(xlo, xhi);
    if (blocked.has(tx) || region.trailRow[tx] < 0) continue;
    const ty = region.trailRow[tx];
    const dy = rng.pick([-3, -2, 2, 3]);
    const y = ty + dy;
    if (y < 1 || y > MAP_H - 2) continue;
    if (region.tiles[y][tx].t === 'trail') continue;
    const key = `${tx},${y}`;
    if (taken.has(key)) continue;
    let crosses = false;
    for (let yy = ty + Math.sign(dy); yy !== y; yy += Math.sign(dy)) if (region.tiles[yy][tx].t === 'trail') crosses = true;
    if (crosses) continue;
    taken.add(key);
    carveSpur(region, tx, ty, tx, y);
    return { x: tx, y };
  }
  // Fallback: on the trail itself.
  for (let x = xlo; x <= xhi; x++) {
    if (blocked.has(x) || region.trailRow[x] < 0) continue;
    const key = `${x},${region.trailRow[x]}`;
    if (!taken.has(key)) {
      taken.add(key);
      return { x, y: region.trailRow[x] };
    }
  }
  return { x: 3, y: region.trailRow[3] };
}

function spawnCells(region, taken) {
  const out = [];
  const blocked = blockedCols(region);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 3; x < MAP_W - 2; x++) {
      if (blocked.has(x) || taken.has(`${x},${y}`)) continue;
      if (!beastCanEnter(region, x, y) || region.tiles[y][x].t === 'trail') continue;
      const ty = region.trailRow[x];
      if (Math.abs(ty - y) >= 1 && Math.abs(ty - y) <= 2) out.push({ x, y });
    }
  }
  return out;
}

/** The whole pass for a seed: deterministic, every region connected to the next, gear always before its gate. */
export function generateWorld(seed) {
  const rng = makeRng(mixSeed(seed, 1));
  const middle = rng.shuffle(MIDDLE_BIOMES);
  const biomes = ['meadow', ...middle, 'summit'];
  const prefixes = rng.shuffle(PREFIXES);
  const ys = [];
  for (let i = 0; i <= REGION_COUNT; i++) ys.push(rng.range(3, MAP_H - 4));
  const regions = [];
  const rngs = [];
  for (let i = 1; i <= REGION_COUNT; i++) {
    const biome = biomes[i - 1];
    const name = biome === 'meadow' ? 'TRAILHEAD MEADOW' : biome === 'summit' ? 'THE SUMMIT' : `${prefixes[i]} ${BIOMES[biome].label}`;
    const { region, rng: r } = buildRegion(seed, i, biome, name, ys[i - 1], ys[i]);
    regions.push(region);
    rngs.push(r);
  }
  const quest = planQuest(seed);
  const taken = regions.map(() => new Set());

  // Gear: each gate's gear sits in a side pocket of an earlier region.
  const gear = [];
  const perRegion = new Array(REGION_COUNT + 1).fill(0);
  const gated = regions.filter((r) => r.gate).sort((a, b) => a.index - b.index);
  for (const g of gated) {
    const choices = [];
    for (let r = 1; r < g.index; r++) choices.push(r);
    choices.sort((a, b) => perRegion[a] - perRegion[b] || b - a);
    const best = choices.filter((r) => perRegion[r] === perRegion[choices[0]]);
    const ri = rng.pick(best);
    perRegion[ri]++;
    const reg = regions[ri - 1];
    const xhi = reg.gate ? reg.gateX - 2 : MAP_W - 4;
    const p = pocket(reg, rngs[ri - 1], 2, Math.max(2, xhi), taken[ri - 1]);
    gear.push({ id: g.gate.need, region: ri, x: p.x, y: p.y, taken: false });
  }

  // The quest target, east of any gate in its region.
  const qr = regions[quest.region - 1];
  const qrng = rngs[quest.region - 1];
  const qlo = Math.max(qr.gate ? qr.gateX + 2 : 9, 9);
  const spawns = [];
  if (quest.type === 'relic') {
    const p = pocket(qr, qrng, qlo, 13, taken[quest.region - 1]);
    setTile(qr, p.x, p.y, 'relic');
    quest.x = p.x;
    quest.y = p.y;
    const ty = qr.trailRow[p.x];
    const wy = p.y + Math.sign(ty - p.y);
    taken[quest.region - 1].add(`${p.x},${wy}`);
    qr.spawns.push({ kind: 'warden', x: p.x, y: wy, quest: true });
  } else if (quest.type === 'curse') {
    const x = qrng.range(qlo, 13);
    const rows = qr.trail.filter(([tx]) => tx === x).map(([, ty]) => ty);
    const top = Math.min(...rows);
    const y = top >= 2 ? top - 1 : Math.max(...rows) + 1;
    setTile(qr, x, y, 'totem');
    quest.x = x;
    quest.y = y;
    taken[quest.region - 1].add(`${x},${y}`);
  } else {
    const x = qrng.range(qlo, 13);
    quest.x = x;
    quest.y = qr.trailRow[x];
    taken[quest.region - 1].add(`${x},${quest.y}`);
    qr.spawns.push({ kind: 'maw', x, y: quest.y, quest: true });
  }
  quest.clue = clueText(quest, qr.name);
  spawns.push(...qr.spawns);

  // Ordinary beasts near the trail: one in the meadow, two everywhere else.
  for (const reg of regions) {
    const r = rngs[reg.index - 1];
    const count = reg.index === 1 ? 1 : 2;
    const kinds = kindsForBiome(reg.biome);
    const cells = r.shuffle(spawnCells(reg, taken[reg.index - 1]));
    for (let i = 0; i < count && i < cells.length; i++) {
      const c = cells[i];
      taken[reg.index - 1].add(`${c.x},${c.y}`);
      reg.spawns.push({ kind: reg.index === 1 ? 'crow' : r.pick(kinds), x: c.x, y: c.y, quest: false });
    }
  }
  const avalanche = planAvalanche(seed, quest.region);
  return { seed, regions, quest, gear, avalanche };
}

/** Breadth-first reachability inside one region (beasts ignored); `canEnter(x, y)` decides passability. */
export function reachable(region, from, to, canEnter) {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [from];
  while (queue.length) {
    const c = queue.shift();
    if (c.x === to.x && c.y === to.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || !canEnter(nx, ny)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

/**
 * The avalanche of the return journey: the trail column in the planned region becomes rubble,
 * and a NEW ROUTE (green ^) opens around it on the planned side.
 */
export function sealTrail(world) {
  const plan = world.avalanche;
  const region = world.regions[plan.region - 1];
  const cx = region.sealCol;
  const ty = region.trailRow[cx];
  let side = plan.side;
  let ny = ty + side * 2;
  if (ny < 1 || ny > MAP_H - 2) {
    side = -side;
    ny = ty + side * 2;
  }
  const route = [];
  for (let y = 0; y < MAP_H; y++) if (y !== ny) setTile(region, cx, y, 'sealed');
  setTile(region, cx, ny, 'newroute');
  route.push({ x: cx, y: ny });
  for (const x of [cx - 1, cx + 1]) {
    for (let y = ty + side; y !== ny + side; y += side) {
      const t = region.tiles[y][x].t;
      if (t !== 'trail') setTile(region, x, y, 'newroute');
      route.push({ x, y });
    }
  }
  region.sealed = { x: cx, y: ty, routeY: ny };
  return { region: plan.region, x: cx, y: ty, route };
}
