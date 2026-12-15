// render.js: draws the whole screen: banner, quest strip, region strip, the dense ASCII mountain map, gear bar and footer.
import { MAP_W, MAP_H, REGION_COUNT } from './world.js';
import { GEAR, GEAR_ORDER, GATES, altPriceText } from './gear.js';
import { currentRegion, aliveBeasts, duelBeast, isDark } from './game.js';
import { currentIntent } from './beasts.js';
import { questTitle } from './quest.js';
import { CREDITS } from './art.js';
import { SCREEN_W, SCREEN_H, LAYOUT as L, COLORS as C, text, measure, fitSize, box, bar, rgb } from './canvas.js';
import { drawSidePanel, drawOutcome } from './panels.js';

const BIOME_BG = {
  meadow: [30, 46, 30], pinewood: [20, 40, 28], scree: [46, 40, 32], glacier: [30, 48, 66], cave: [16, 16, 22],
  ridge: [40, 34, 50], pools: [18, 42, 48], ashfield: [48, 30, 26], summit: [48, 56, 70],
};
const BAND_FG = ['#8f9c84', '#a9b29a', '#c4c6b4', '#dcdcd2', '#f6f6f0'];
const TYPE_STYLE = {
  grass: { fg: '#8ed35e' }, brush: { fg: '#6fc25a' }, pine: { fg: '#4fb85f', bg: [16, 46, 26] }, rock: { fg: '#9c958c', bg: [52, 50, 48] },
  ice: { fg: '#aef0ff', bg: [34, 86, 112] }, scree: { fg: '#dcae7c', bg: [56, 44, 34] }, spring: { fg: '#62e0f0', bg: [16, 62, 76] },
  drop: { fg: '#9a7ad8', bg: [8, 6, 14] }, ash: { fg: '#b89482', bg: [58, 38, 32] }, snow: { fg: '#f2f6ff' },
  trail: { fg: '#fff2c8', bg: [150, 108, 46] }, alt: { fg: '#ffe08a', bg: [150, 80, 10] }, altpath: { fg: '#ffd090', bg: [110, 60, 20] },
  gate: { fg: '#ffffff', bg: [120, 26, 22] }, newroute: { fg: '#8cff8c', bg: [26, 92, 30] }, sealed: { fg: '#ffd0c8', bg: [110, 24, 20] },
  relic: { fg: '#ffe066', bg: [90, 70, 10] }, totem: { fg: '#f0a0ff', bg: [70, 20, 80] },
};
const WALL_STYLE = {
  icefall: { fg: '#16384c', bg: [150, 214, 236] }, chasm: { fg: '#a888ff', bg: [6, 4, 12] }, dark: { fg: '#5a5a66', bg: [4, 4, 6] },
  cliff: { fg: '#2a1c10', bg: [200, 170, 130] }, storm: { fg: '#ffe0c0', bg: [150, 60, 30] },
};

function tileStyle(region, t) {
  const base = BIOME_BG[region.biome];
  const lift = t.h * 46;
  let bg = [base[0] + lift, base[1] + lift, base[2] + lift * 1.1];
  let fg = BAND_FG[Math.min(4, Math.floor(t.h * 5))];
  const s = t.t === 'wall' ? WALL_STYLE[region.gate.id] : TYPE_STYLE[t.t];
  if (s) {
    if (s.fg) fg = s.fg;
    if (s.bg) bg = s.bg.map((v) => v + lift * 0.35);
  }
  if (region.biome === 'cave' && !['trail', 'gate', 'alt', 'altpath', 'newroute', 'sealed', 'relic', 'totem'].includes(t.t)) bg = bg.map((v) => v * 0.7);
  return { fg, bg: rgb(bg) };
}

export function tileCenter(x, y) {
  return { cx: L.mapX + x * L.tileW + L.tileW / 2, cy: L.mapY + y * L.tileH + L.tileH / 2 };
}

/** Map labels that avoid each other: tries above, below, right and left of their anchor. */
function makeLabeler(g) {
  const placed = [];
  const mapR = { x0: L.mapX, y0: L.mapY, x1: L.mapX + MAP_W * L.tileW, y1: L.mapY + MAP_H * L.tileH };
  const hit = (r) => placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0);
  return {
    block(cx, cy, rad) {
      placed.push({ x0: cx - rad, y0: cy - rad, x1: cx + rad, y1: cy + rad, solid: true });
    },
    add(label, cx, cy, fg, bg, opts = {}) {
      const size = opts.size || 17;
      const w = measure(g, label, size) + 10;
      const h = size + 8;
      const off = opts.offsets || [[0, -34], [0, 34], [w / 2 + 28, 0], [-w / 2 - 28, 0], [0, -60], [0, 60]];
      for (let i = 0; i < off.length; i++) {
        const [ox, oy] = off[i];
        let x0 = cx + ox - w / 2;
        let y0 = cy + oy - h / 2;
        x0 = Math.max(mapR.x0 + 1, Math.min(mapR.x1 - w - 1, x0));
        y0 = Math.max(mapR.y0 + 1, Math.min(mapR.y1 - h - 1, y0));
        const r = { x0, y0, x1: x0 + w, y1: y0 + h };
        // A label that collides tries its next spot; the last spot is used only if `force` is set.
        if (hit(r) && (i < off.length - 1 || !opts.force)) continue;
        placed.push(r);
        box(g, x0, y0, w, h, bg, fg, 2);
        text(g, label, x0 + w / 2, y0 + h - 7, size, fg, { align: 'center' });
        return r;
      }
      return null;
    },
  };
}

function drawRing(g, cx, cy, r, stroke, fill, lw) {
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = lw;
  g.strokeStyle = stroke;
  g.stroke();
}

function drawArrow(g, from, to, color) {
  const ang = Math.atan2(to.cy - from.cy, to.cx - from.cx);
  const sx = from.cx + Math.cos(ang) * 22;
  const sy = from.cy + Math.sin(ang) * 22;
  const ex = to.cx - Math.cos(ang) * 26;
  const ey = to.cy - Math.sin(ang) * 26;
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(ex, ey);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(ex + Math.cos(ang) * 12, ey + Math.sin(ang) * 12);
  g.lineTo(ex + Math.cos(ang + 2.4) * 14, ey + Math.sin(ang + 2.4) * 14);
  g.lineTo(ex + Math.cos(ang - 2.4) * 14, ey + Math.sin(ang - 2.4) * 14);
  g.closePath();
  g.fill();
}

function drawBanner(g, state) {
  const p = state.player;
  box(g, 0, 0, SCREEN_W, L.bannerH, '#0b1016');
  text(g, 'WHEN THE MOUNTAIN CALLS', 12, 33, 19, C.amber);
  text(g, 'HP', 290, 33, 20, C.ink);
  bar(g, 318, 14, 104, 22, p.hp / p.maxHp, C.red);
  text(g, `${Math.max(0, p.hp)}/${p.maxHp}`, 430, 36, 28, C.red);
  text(g, 'STA', 536, 33, 20, C.ink);
  bar(g, 578, 14, 90, 22, p.sta / p.maxSta, C.blue);
  text(g, `${p.sta}/${p.maxSta}`, 676, 36, 28, C.blue);
  const r = currentRegion(state);
  const rw = text(g, `REGION ${state.region}/9`, 790, 35, 28, C.amber);
  const seed = `SEED ${state.seed}`;
  const sw = measure(g, seed, 22);
  const nameMax = SCREEN_W - 14 - sw - (790 + rw + 12) - 14;
  text(g, r.name, 790 + rw + 12, 33, fitSize(g, r.name, nameMax, 20, 14), C.ink);
  text(g, seed, SCREEN_W - 12, 33, 22, C.gold, { align: 'right' });
}

function drawQuestStrip(g, state) {
  const y = L.questY;
  box(g, 0, y, SCREEN_W, L.questH, '#22190e');
  g.fillStyle = '#4a3410';
  g.fillRect(0, y + L.questH - 2, SCREEN_W, 2);
  const done = state.quest.done;
  const tag = done ? 'QUEST DONE' : 'QUEST';
  const tw = measure(g, tag, 18) + 14;
  box(g, 8, y + 7, tw, 28, done ? C.green : C.amber);
  text(g, tag, 15, y + 28, 18, '#140e06');
  let x = 8 + tw + 10;
  const title = done ? 'RETURN TO THE REGION 1 EXIT' : questTitle(state.quest);
  x += text(g, title, x, y + 29, 21, done ? C.green : C.ink) + 18;
  x += text(g, 'TRUE CLUE:', x, y + 28, 18, C.green) + 10;
  const clue = state.quest.clue;
  text(g, clue, x, y + 28, fitSize(g, clue, SCREEN_W - x - 10, 18, 14), C.gold);
}

function drawRegionStrip(g, state) {
  const bw = 76;
  const gap = 6;
  const y = L.stripY;
  const sealedRegion = state.change ? state.change.sealed.region : -1;
  for (let i = 1; i <= REGION_COUNT; i++) {
    const x = L.mapX + (i - 1) * (bw + gap);
    const cur = i === state.region;
    const seen = state.route.includes(i);
    box(g, x, y, bw, L.stripH, cur ? '#3d2c10' : seen ? '#202c3a' : '#141b24', cur ? C.amber : seen ? '#56677c' : '#2a3442', cur ? 4 : 2);
    if (i < REGION_COUNT) text(g, '-', x + bw + gap / 2, y + 34, 20, C.dim, { align: 'center' });
    text(g, String(i), x + 8, y + 31, 28, cur ? C.amber : seen ? C.ink : C.soft);
    let gx = x + 32;
    if (i === state.quest.region) {
      text(g, '*', gx, y + 30, 26, state.quest.done ? C.green : C.gold);
      gx += 17;
    }
    for (const it of state.gearItems) {
      if (it.region === i && !it.taken) {
        text(g, GEAR[it.id].glyph, gx, y + 29, 22, C.amber);
        gx += 14;
      }
    }
    const r = state.world.regions[i - 1];
    text(g, r.short, x + 6, y + 53, 16, cur ? C.amber : C.soft);
    if (r.gate) text(g, GEAR[r.gate.need].glyph, x + bw - 8, y + 27, 20, state.player.gear.includes(r.gate.need) ? C.green : C.red, { align: 'right' });
    if (i === sealedRegion) {
      g.strokeStyle = C.red;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + 6, y + 6);
      g.lineTo(x + bw - 6, y + L.stripH - 6);
      g.moveTo(x + bw - 6, y + 6);
      g.lineTo(x + 6, y + L.stripH - 6);
      g.stroke();
      text(g, '^', x + bw - 12, y + 26, 26, C.green, { align: 'center' });
    }
  }
}

function drawMap(g, state) {
  const r = currentRegion(state);
  const p = state.player;
  const dark = isDark(state);
  g.textAlign = 'center';
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = r.tiles[y][x];
      const s = tileStyle(r, t);
      const px = L.mapX + x * L.tileW;
      const py = L.mapY + y * L.tileH;
      g.fillStyle = s.bg;
      g.fillRect(px, py, L.tileW, L.tileH);
      let fg = s.fg;
      if (t.t === 'gate') fg = p.gear.includes(r.gate.need) ? C.green : '#ffffff';
      text(g, t.g, px + L.tileW / 2, py + L.tileH / 2 + 11, t.t === 'trail' ? 36 : 31, fg, { align: 'center' });
    }
  }
  // The trail as one winding amber line, so it reads even when the map is shrunk.
  g.strokeStyle = 'rgba(255,190,90,0.55)';
  g.lineWidth = 5;
  g.setLineDash([10, 8]);
  g.beginPath();
  r.trail.forEach(([x, y], i) => {
    const c = tileCenter(x, y);
    if (i === 0) g.moveTo(c.cx - L.tileW / 2, c.cy);
    else g.lineTo(c.cx, c.cy);
  });
  const last = r.trail[r.trail.length - 1];
  const lc = tileCenter(last[0], last[1]);
  g.lineTo(lc.cx + L.tileW / 2, lc.cy);
  g.stroke();
  g.setLineDash([]);
  // The gate wall: outlined in red so the barrier reads as one line across the region.
  if (r.gate) {
    g.strokeStyle = C.red;
    g.lineWidth = 3;
    g.strokeRect(L.mapX + r.gateX * L.tileW + 1.5, L.mapY + 1.5, L.tileW - 3, MAP_H * L.tileH - 3);
  }
  if (r.sealed) {
    g.strokeStyle = '#ff8070';
    g.lineWidth = 3;
    g.strokeRect(L.mapX + r.sealed.x * L.tileW + 1.5, L.mapY + 1.5, L.tileW - 3, MAP_H * L.tileH - 3);
  }
  if (dark) {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
        if (d > 3) {
          g.fillStyle = 'rgba(0,0,0,0.6)';
          g.fillRect(L.mapX + x * L.tileW, L.mapY + y * L.tileH, L.tileW, L.tileH);
        }
      }
    }
  }
  g.strokeStyle = '#3a4656';
  g.lineWidth = 2;
  g.strokeRect(L.mapX - 1, L.mapY - 1, MAP_W * L.tileW + 2, MAP_H * L.tileH + 2);
}

function drawEntities(g, state) {
  const r = currentRegion(state);
  const p = state.player;
  const lab = makeLabeler(g);
  const pc = tileCenter(p.x, p.y);
  const duel = duelBeast(state);
  const beasts = aliveBeasts(state);
  lab.block(pc.cx, pc.cy, 24);
  for (const b of beasts) {
    const c = tileCenter(b.x, b.y);
    lab.block(c.cx, c.cy, 22);
  }
  // Gear lying in this region.
  for (const it of state.gearItems) {
    if (it.taken || it.region !== state.region) continue;
    const c = tileCenter(it.x, it.y);
    box(g, c.cx - 20, c.cy - 19, 40, 38, '#3a2a08', C.gold, 3);
    text(g, GEAR[it.id].glyph, c.cx, c.cy + 11, 32, C.gold, { align: 'center' });
    lab.block(c.cx, c.cy, 20);
    lab.add(GEAR[it.id].name, c.cx, c.cy, C.gold, '#2a1e06');
  }
  // Quest object.
  if (state.region === state.quest.region && !state.quest.done && state.quest.type !== 'beast') {
    const q = state.quest;
    const c = tileCenter(q.x, q.y);
    drawRing(g, c.cx, c.cy, 21, q.type === 'relic' ? C.gold : C.violet, 'rgba(0,0,0,0.35)', 4);
    text(g, q.type === 'relic' ? '*' : 'Y', c.cx, c.cy + 11, 34, q.type === 'relic' ? C.gold : C.violet, { align: 'center' });
    lab.block(c.cx, c.cy, 22);
    lab.add(q.type === 'relic' ? 'THE RELIC' : `CURSE TOTEM ${q.hits}/${p.gear.includes('axe') ? 2 : 3}`, c.cx, c.cy, q.type === 'relic' ? C.gold : C.violet, '#1a0e22');
  }
  // Beasts in red rings.
  for (const b of beasts) {
    const c = tileCenter(b.x, b.y);
    const col = b.dazed > 0 ? C.dim : b.enraged ? C.orange : C.red;
    drawRing(g, c.cx, c.cy, 21, col, '#3a0d0a', b === duel ? 5 : 4);
    if (b.enraged) drawRing(g, c.cx, c.cy, 25, col, 'rgba(0,0,0,0)', 2);
    text(g, b.letter, c.cx, c.cy + 11, 32, '#ffffff', { align: 'center' });
  }
  // The adventurer.
  drawRing(g, pc.cx, pc.cy, 22, C.amber, '#2a1a00', 5);
  text(g, '@', pc.cx, pc.cy + 11, 34, C.amber, { align: 'center' });
  if (duel) {
    const bc = tileCenter(duel.x, duel.y);
    drawArrow(g, bc, pc, C.red);
  }
  lab.add('YOU', pc.cx, pc.cy, C.amber, '#1c1200', { force: true, offsets: [[0, 34], [0, -34], [-50, 0], [50, 0]] });
  for (const b of beasts) {
    const c = tileCenter(b.x, b.y);
    const it = currentIntent(b);
    let label = b.name;
    if (b === duel) label = isDark(state) ? `${b.name}: INTENT ???` : `${b.name}: ${it.name} ${it.dmg}`;
    else if (b.enraged) label = `ENRAGED ${b.name.split(' ').pop()}`;
    else if (b.dazed > 0) label = `${b.name.split(' ').pop()} (LOST YOU)`;
    lab.add(label, c.cx, c.cy, b.enraged ? C.orange : C.red, '#2a0806', { force: b === duel });
  }
  // Exits on the map itself.
  const west = tileCenter(0, r.entryY);
  const westText = state.region > 1 ? `< to Region ${state.region - 1}` : state.returning ? '< EXIT: WIN HERE' : '< TRAILHEAD';
  lab.add(westText, west.cx, west.cy, state.region === 1 && state.returning ? C.green : C.ink, '#10161e', { offsets: [[60, -32], [60, 32], [70, 0]] });
  const east = tileCenter(MAP_W - 1, r.exitY);
  const eastText = state.region < REGION_COUNT ? `to Region ${state.region + 1} >` : 'SUMMIT: NO WAY EAST';
  lab.add(eastText, east.cx, east.cy, C.ink, '#10161e', { offsets: [[-62, -32], [-62, 32], [-74, 0]] });
  // Gate, ALT route, avalanche.
  if (r.gate) {
    const gc = tileCenter(r.gateX, r.gateY);
    const owned = p.gear.includes(r.gate.need);
    lab.add(owned ? `${GEAR[r.gate.need].name}: OPEN` : `NEED ${GEAR[r.gate.need].name}`, gc.cx, gc.cy, owned ? C.green : '#ffffff', owned ? '#103010' : '#8a1c16', { size: 18, force: true });
    const ac = tileCenter(r.altX, r.altY);
    lab.add(`ALT ${r.gate.alt}: ${altPriceText(r.gate)}`, ac.cx, ac.cy, C.amber, '#3a2204', { size: 17, force: true });
  }
  if (r.sealed) {
    const sc = tileCenter(r.sealed.x, r.sealed.y);
    lab.add('### SEALED', sc.cx, sc.cy, '#ffffff', '#8a1c16', { size: 18, force: true, offsets: [[0, 0], [0, -34], [0, 34]] });
    const nc = tileCenter(r.sealed.x, r.sealed.routeY);
    lab.add('^ NEW ROUTE', nc.cx, nc.cy, '#c8ffc8', '#145a18', { size: 18, force: true });
  }
  // Terrain consequences, at the first such tile beside the trail.
  const notes = [['ice', 'ICE: SLIDE', '#aef0ff'], ['scree', 'SCREE: TUMBLE', '#ffd2a0'], ['drop', 'DROP: FALL', '#c8a8ff'], ['brush', 'BRUSH: COVER', '#a8f090']];
  let shown = 0;
  for (const [type, label, col] of notes) {
    if (shown >= 2) break;
    const cell = findNear(r, type, p);
    if (!cell) continue;
    const c = tileCenter(cell.x, cell.y);
    if (lab.add(label, c.cx, c.cy, col, '#0e141c', { size: 17 })) shown++;
  }
}

/** The tile of a type nearest the player (beside the trail when possible), for its map note. */
function findNear(r, type, p) {
  let best = null;
  let bd = 99;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (r.tiles[y][x].t !== type) continue;
      const d = Math.abs(x - p.x) + Math.abs(y - p.y) + (Math.abs(r.trailRow[x] - y) <= 1 ? 0 : 4);
      if (d < bd && d > 1) {
        bd = d;
        best = { x, y };
      }
    }
  }
  return best;
}

function drawGearBar(g, state) {
  const y = L.gearY;
  const sw = (SCREEN_W - 16 - 4 * 6) / 5;
  GEAR_ORDER.forEach((id, i) => {
    const x = 8 + i * (sw + 6);
    const owned = state.player.gear.includes(id);
    const gear = GEAR[id];
    const gate = GATES[gear.gate];
    const where = state.world.regions.find((r) => r.gate && r.gate.id === gate.id);
    box(g, x, y, sw, L.gearH, owned ? '#3a2a0e' : '#141a22', owned ? C.amber : '#2c3644', owned ? 3 : 2);
    box(g, x + 6, y + 6, 40, 40, owned ? '#1c1204' : '#0e1218', owned ? C.amber : '#2c3644', 2);
    text(g, gear.glyph, x + 26, y + 38, 32, owned ? C.amber : '#4a5262', { align: 'center' });
    const nw = text(g, gear.name, x + 54, y + 22, 19, owned ? C.amber : C.dim);
    text(g, CARD_NAME[gear.verb], x + 54 + nw + 8, y + 22, 17, owned ? C.blue : '#3c4656');
    const line = `opens ${gate.name}${where ? ` R${where.index}` : ''}`;
    text(g, owned ? line : `MISSING: ${gate.name}`, x + 54, y + 44, fitSize(g, line, sw - 60, 17, 14), owned ? C.green : '#a0505a');
  });
}

const CARD_NAME = { anchor: 'ANCHOR', kick: 'KICK', lasso: 'LASSO', flare: 'FLARE', vanish: 'VANISH' };

function drawFooter(g, state) {
  const y = L.footY;
  box(g, 0, y, SCREEN_W, SCREEN_H - y, '#0b1016');
  const msg = state.message || '';
  text(g, msg, 12, y + 17, fitSize(g, msg, SCREEN_W - 24, 17, 14), C.amber);
  text(g, 'WASD/ARROWS move  1-4 card  TAB gear  . wait  R restart  N new seed', 12, y + 34, 16, C.soft);
  text(g, CREDITS, SCREEN_W - 12, y + 34, 16, C.green, { align: 'right' });
}

/** Draws one full frame and returns the click targets (duel rows, map tiles). */
export function render(g, state) {
  const hits = { rows: [], map: { x: L.mapX, y: L.mapY, tw: L.tileW, th: L.tileH, w: MAP_W, h: MAP_H } };
  box(g, 0, 0, SCREEN_W, SCREEN_H, C.bg);
  drawBanner(g, state);
  drawQuestStrip(g, state);
  if (state.mode === 'over') {
    drawOutcome(g, state);
  } else {
    drawRegionStrip(g, state);
    drawMap(g, state);
    drawEntities(g, state);
    drawSidePanel(g, state, hits);
  }
  drawGearBar(g, state);
  drawFooter(g, state);
  return hits;
}
