// panels.js: the right-hand panels (duel forecast, region brief, THE PASS HAS CHANGED) and the full outcome screen.
import { LAYOUT as L, COLORS as C, SCREEN_W, text, measure, fitSize, box, bar, wrap } from './canvas.js';
import { currentRegion, aliveBeasts, duelBeast, duelForecast, isDark, runReport } from './game.js';
import { currentIntent, nextIntent, intentText } from './beasts.js';
import { GEAR, altPriceText, gearVerbs } from './gear.js';
import { tileAt } from './world.js';
import { questDoneText } from './quest.js';
import { portraitFor, MOUNTAIN, CAIRN, CREDITS } from './art.js';

const TERRAIN_NAME = {
  trail: 'TRAIL', slope: 'SLOPE', grass: 'GRASS', brush: 'BRUSH (COVER)', ice: 'ICE (SLIPPERY)', scree: 'SCREE (LOOSE)', ash: 'ASH',
  snow: 'SNOW', altpath: 'ALT PATH', newroute: 'NEW ROUTE', relic: 'RELIC LEDGE', alt: 'ALT LEDGE',
};

export function drawSidePanel(g, state, hits) {
  const x = L.panelX;
  const y = L.panelY;
  box(g, x, y, L.panelW, L.panelH, C.panel, C.panelEdge, 2);
  if (state.mode === 'duel') drawDuel(g, state, hits);
  else if (state.returning) drawChanged(g, state);
  else drawRegionBrief(g, state);
}

function drawDuel(g, state, hits) {
  const b = duelBeast(state);
  const x0 = L.panelX;
  const w = L.panelW;
  let y = L.panelY;
  const dark = isDark(state);
  const it = currentIntent(b);
  const then = nextIntent(b);
  // Header.
  box(g, x0, y, w, 44, '#4a1210');
  text(g, b.name, x0 + 12, y + 32, fitSize(g, b.name, 230, 28, 18), '#ffffff');
  const kind = b.quest ? 'QUEST BEAST' : b.enraged ? 'ENRAGED BEAST' : 'ORDINARY BEAST';
  text(g, `${kind} - TURN ${state.duel.turn}`, x0 + w - 12, y + 30, 18, '#ffc8c0', { align: 'right' });
  y += 50;
  // Portrait and status.
  box(g, x0 + 8, y, 150, 120, '#120c0c', '#5a2420', 2);
  portraitFor(b.kind).forEach((line, i) => text(g, line, x0 + 13, y + 20 + i * 18.5, 17, b.enraged ? C.orange : '#ff9a8a'));
  const sx = x0 + 170;
  text(g, `HP ${b.hp}/${b.maxHp}`, sx, y + 28, 28, C.red);
  bar(g, sx, y + 38, w - 182, 16, b.hp / b.maxHp, C.red);
  const reg = currentRegion(state);
  const pt = tileAt(reg, state.player.x, state.player.y);
  const bt = tileAt(reg, b.x, b.y);
  const behind = tileAt(reg, b.x + Math.sign(b.x - state.player.x), b.y + Math.sign(b.y - state.player.y));
  const bn = behind ? TERRAIN_NAME[behind.t] || (behind.t === 'drop' ? 'DROP (FALL!)' : behind.t === 'rock' || behind.t === 'pine' || behind.t === 'wall' ? 'ROCK (SLAM)' : behind.t.toUpperCase()) : 'MAP EDGE';
  text(g, `IT ON:  ${TERRAIN_NAME[bt.t] || bt.t.toUpperCase()}`, sx, y + 76, 18, C.soft);
  text(g, `BEHIND: ${bn}`, sx, y + 96, 18, behind && ['scree', 'ice', 'drop'].includes(behind.t) ? C.gold : C.soft);
  text(g, `YOU ON: ${TERRAIN_NAME[pt.t] || pt.t.toUpperCase()}`, sx, y + 116, 18, C.soft);
  y += 126;
  // Intent forecast.
  box(g, x0 + 8, y, w - 16, 56, '#2a0c0a', C.red, 2);
  const itText = dark ? 'INTENT ???  (NO LANTERN)' : `INTENT > ${intentText(it)}`;
  text(g, itText, x0 + 18, y + 29, fitSize(g, itText, w - 36, 26, 18), '#ff8a7a');
  text(g, dark ? 'THEN > ???' : `THEN > ${intentText(then)}`, x0 + 18, y + 50, 18, '#d89890');
  y += 61;
  // Four priced rows.
  const rows = duelForecast(state);
  const multi = gearVerbs(state.player).length > 1;
  const rowH = 57;
  rows.forEach((o, i) => {
    const ry = y + i * (rowH + 3);
    const lethal = o.available && o.take >= state.player.hp && !dark;
    box(g, x0 + 8, ry, w - 16, rowH, o.available ? '#202a38' : '#161b22', lethal ? C.red : o.killed ? C.green : '#3e4c60', lethal || o.killed ? 3 : 2);
    hits.rows.push({ x: x0 + 8, y: ry, w: w - 16, h: rowH, slot: i });
    box(g, x0 + 16, ry + 6, 30, 30, o.available ? C.amber : '#4a4a4a');
    text(g, String(i + 1), x0 + 31, ry + 30, 24, '#120c04', { align: 'center' });
    let name = o.name;
    if (i === 3 && multi) name += ' >TAB';
    text(g, name, x0 + 54, ry + 29, fitSize(g, name, 130, 22, 16), o.available ? '#ffffff' : C.dim);
    if (o.available) {
      text(g, `DEAL ${o.deal}`, x0 + 190, ry + 30, 26, C.green);
      text(g, dark ? 'TAKE ?' : `TAKE ${o.take}`, x0 + 300, ry + 30, 26, C.red);
      text(g, `STA${o.sta >= 0 ? '+' : ''}${o.sta}`, x0 + w - 18, ry + 30, 24, C.blue, { align: 'right' });
    }
    const words = (dark && o.available ? o.words.filter((s) => !/TAKE|HIT|SLIP|KNOCK|HALVE|REACH/.test(s)).concat('HIT UNKNOWN') : o.words).slice(0, 3);
    const line = words.join(' / ');
    text(g, line, x0 + 18, ry + 50, fitSize(g, line, w - 36, 17, 14), lethal ? C.red : o.killed ? C.green : C.amber);
  });
  y += 4 * (rowH + 3);
  text(g, 'Every card costs HP, stamina or ground.', x0 + w / 2, y + 17, 17, C.soft, { align: 'center' });
  text(g, 'Pick your price.', x0 + w / 2, y + 37, 17, C.gold, { align: 'center' });
}

function gateBlock(g, state, x0, y, w) {
  const r = currentRegion(state);
  if (!r.gate) return y;
  const gate = r.gate;
  const owned = state.player.gear.includes(gate.need);
  const loud = state.notice && state.notice.type === 'gate';
  box(g, x0 + 8, y, w - 16, 150, loud ? '#3c0e0c' : '#241414', owned ? C.green : C.red, loud ? 4 : 2);
  text(g, `GATE: ${gate.name}`, x0 + 20, y + 30, 22, owned ? C.green : C.red);
  text(g, `NEED ${GEAR[gate.need].name} ${GEAR[gate.need].glyph}`, x0 + 20, y + 64, 30, owned ? C.green : '#ffffff');
  const item = state.gearItems.find((it) => it.id === gate.need);
  const status = owned ? 'YOU CARRY IT: WALK THROUGH FREE' : item && !item.taken ? `MISSING: IT LIES IN REGION ${item.region}` : 'MISSING';
  text(g, status, x0 + 20, y + 92, 18, owned ? C.green : '#ff9a90');
  text(g, `ALT ${gate.alt}: ${altPriceText(gate)}`, x0 + 20, y + 128, fitSize(g, `ALT ${gate.alt}: ${altPriceText(gate)}`, w - 40, 28, 18), C.amber);
  return y + 158;
}

function beastList(g, state, x0, y, w, maxY) {
  const beasts = aliveBeasts(state);
  text(g, beasts.length ? 'BEASTS HERE (walk into one to duel)' : 'NO BEASTS IN SIGHT', x0 + 14, y + 18, 17, C.soft);
  y += 26;
  const dark = isDark(state);
  for (const b of beasts) {
    if (y + 40 > maxY) break;
    const it = currentIntent(b);
    text(g, b.letter, x0 + 26, y + 22, 26, b.enraged ? C.orange : C.red, { align: 'center' });
    text(g, `${b.enraged ? 'ENRAGED ' : ''}${b.name} ${b.hp}hp`, x0 + 46, y + 18, 18, b.enraged ? C.orange : '#ff9a8a');
    const cyc = dark ? 'INTENT ???' : b.cycle.map((c) => `${c.name} ${c.dmg}`).join(' > ');
    text(g, cyc, x0 + 46, y + 38, fitSize(g, cyc, w - 60, 17, 13), C.soft);
    y += 46;
  }
  return y;
}

function terrainTips(g, x0, y, w) {
  const tips = [
    ['=', '#aef0ff', 'ICE: shoved beasts SLIDE +2/tile'],
    ['%', '#dcae7c', 'SCREE: shoved beasts TUMBLE +3'],
    ['v', '#a888ff', 'DROP: a shoved beast FALLS'],
    ['"', '#6fc25a', 'BRUSH: cover halves SPIT/HURL'],
  ];
  tips.forEach(([gl, col, t], i) => {
    text(g, gl, x0 + 26, y + 20 + i * 24, 22, col, { align: 'center' });
    text(g, t, x0 + 46, y + 18 + i * 24, 17, C.soft);
  });
  return y + tips.length * 24 + 6;
}

function drawRegionBrief(g, state) {
  const r = currentRegion(state);
  const x0 = L.panelX;
  const w = L.panelW;
  let y = L.panelY;
  box(g, x0, y, w, 44, '#1e2a3a');
  text(g, `REGION ${r.index}/9`, x0 + 12, y + 32, 28, C.amber);
  text(g, r.name, x0 + w - 12, y + 30, fitSize(g, r.name, 290, 20, 14), C.ink, { align: 'right' });
  y += 52;
  y = gateBlock(g, state, x0, y, w);
  if (r.gate && !state.player.gear.includes(r.gate.need)) {
    const need = GEAR[r.gate.need];
    const item = state.gearItems.find((it) => it.id === r.gate.need);
    box(g, x0 + 8, y, w - 16, 92, '#161e14', '#3c5a34', 2);
    text(g, 'YOUR CHOICE:', x0 + 18, y + 22, 18, C.ink);
    const a = item && !item.taken ? `A) BACK TO REGION ${item.region} FOR ${need.name}` : `A) NO ${need.name} TO FETCH`;
    text(g, a, x0 + 18, y + 46, fitSize(g, a, w - 36, 19, 14), C.green);
    text(g, `   free crossing + ${need.verb.toUpperCase()} in every duel`, x0 + 18, y + 64, 17, C.soft);
    text(g, `B) PAY ${altPriceText(r.gate)} NOW, KEEP GOING`, x0 + 18, y + 86, 19, C.amber);
    y += 100;
  }
  if (isDark(state)) {
    text(g, 'DARK: NO LANTERN, INTENTS HIDDEN', x0 + 14, y + 18, 18, C.violet);
    y += 28;
  }
  y = beastList(g, state, x0, y, w, L.panelY + L.panelH - 110);
  terrainTips(g, x0, L.panelY + L.panelH - 104, w);
}

function drawChanged(g, state) {
  const x0 = L.panelX;
  const w = L.panelW;
  let y = L.panelY;
  const ch = state.change;
  box(g, x0, y, w, 50, '#5a1410');
  text(g, 'THE PASS HAS CHANGED', x0 + w / 2, y + 36, 30, '#ffffff', { align: 'center' });
  y += 58;
  const lines = [
    ['X', C.red, `AVALANCHE SEALED THE TRAIL`, `in REGION ${ch.sealed.region} (### on the map)`],
    ['^', C.green, 'A NEW ROUTE OPENED', `around the debris in REGION ${ch.sealed.region}`],
    ['!', C.orange, `${ch.enraged} BEASTS ENRAGED`, '+4 HP and a FRENZY intent'],
    ['*', C.gold, questDoneText(state.quest), 'the quest is done'],
  ];
  for (const [gl, col, a, b] of lines) {
    text(g, gl, x0 + 28, y + 30, 32, col, { align: 'center' });
    text(g, a, x0 + 54, y + 20, fitSize(g, a, w - 66, 21, 15), col);
    text(g, b, x0 + 54, y + 42, 17, C.soft);
    y += 54;
  }
  box(g, x0 + 8, y, w - 16, 46, '#123018', C.green, 3);
  text(g, 'OBJECTIVE: REACH THE REGION 1 EXIT', x0 + w / 2, y + 31, fitSize(g, 'OBJECTIVE: REACH THE REGION 1 EXIT', w - 30, 23, 16), C.green, { align: 'center' });
  y += 56;
  const r = currentRegion(state);
  text(g, `NOW: REGION ${r.index}/9 ${r.name}`, x0 + 14, y + 18, fitSize(g, `NOW: REGION ${r.index}/9 ${r.name}`, w - 28, 19, 14), C.amber);
  y += 26;
  if (r.gate) {
    const owned = state.player.gear.includes(r.gate.need);
    const s = owned ? `GATE ${r.gate.name}: ${GEAR[r.gate.need].name} OPENS IT` : `GATE ${r.gate.name}: ALT ${altPriceText(r.gate)}`;
    text(g, s, x0 + 14, y + 18, fitSize(g, s, w - 28, 18, 14), owned ? C.green : C.red);
    y += 26;
  }
  beastList(g, state, x0, y, w, L.panelY + L.panelH - 4);
}

/** The run's end: big ASCII mountain, VICTORY or DEATH, and the run report. */
export function drawOutcome(g, state) {
  const rep = runReport(state);
  const won = rep.result === 'VICTORY';
  const top = L.stripY;
  box(g, 0, top, SCREEN_W, L.gearY - top - 4, '#0f141b');
  box(g, 8, top + 4, 640, L.gearY - top - 12, '#121a24', won ? C.green : C.red, 3);
  text(g, won ? 'VICTORY' : 'DEATH', 328, top + 76, 76, won ? C.green : C.red, { align: 'center' });
  const cause = won ? 'THE PASS IS BEHIND YOU' : `KILLED BY ${rep.cause.toUpperCase()}`;
  text(g, cause, 328, top + 108, fitSize(g, cause, 600, 22, 14), C.ink, { align: 'center' });
  MOUNTAIN.forEach((line, i) => {
    const col = i < 2 ? '#ffffff' : i < 6 ? '#cfd6e0' : i < 9 ? '#9aa6b4' : C.amber;
    text(g, line, 24, top + 150 + i * 30, 24, col);
  });
  if (!won) CAIRN.forEach((line, i) => text(g, line, 250, top + 290 + i * 28, 24, C.red));
  else text(g, '@', 24 + 19 * measure(g, ' ', 24), top + 150 + 6 * 30, 26, C.amber);
  // The report.
  const rx = 668;
  box(g, rx, top + 4, SCREEN_W - rx - 8, L.gearY - top - 12, '#121a24', C.panelEdge, 2);
  text(g, 'RUN REPORT', rx + 16, top + 42, 30, C.amber);
  const rows = [
    ['SEED', String(rep.seed), C.gold],
    ['QUEST', rep.quest, C.ink],
    ['RESULT', `${rep.result}${rep.questDone ? ' - QUEST DONE' : ' - QUEST UNFINISHED'}`, won ? C.green : C.red],
    ['REGIONS', `${rep.regions}/9 visited`, C.ink],
    ['TURNS', String(rep.turns), C.ink],
    ['KILLS', String(rep.kills), C.ink],
    ['GEAR', rep.gear.length ? `${rep.gear.length}/5 ${rep.gear.join(', ')}` : 'none', C.amber],
    ['GATES', `${rep.gatesGear} by gear / ${rep.gatesAlt} by ALT price`, C.ink],
    ['CARDS', rep.cards, C.blue],
    ['HP', `${Math.max(0, rep.hp)}/${rep.maxHp}`, C.red],
    ['ROUTE', rep.route, C.soft],
  ];
  let y = top + 82;
  for (const [k, v, col] of rows) {
    text(g, k, rx + 16, y, 20, C.dim);
    const lines = wrap(g, v, SCREEN_W - rx - 150, 20);
    lines.slice(0, 2).forEach((ln, i) => text(g, ln, rx + 124, y + i * 24, 20, col));
    y += 24 * Math.min(2, lines.length) + 5;
  }
  box(g, rx + 16, L.gearY - 70, SCREEN_W - rx - 40, 44, '#2a2010', C.amber, 2);
  text(g, 'R RESTART SEED   N NEW SEED', rx + (SCREEN_W - rx - 8) / 2, L.gearY - 40, 22, C.amber, { align: 'center' });
  text(g, CREDITS, 328, L.gearY - 22, 17, C.green, { align: 'center' });
}
