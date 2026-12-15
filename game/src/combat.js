// combat.js: the duel resolver. resolveCard() prices a card without side effects; the panel shows that price and applyOutcome() pays it.
import { currentIntent } from './beasts.js';
import { gearVerbs } from './gear.js';
import { tileAt, beastCanEnter, playerCanEnter } from './world.js';

export const LOOT_HP = 4;

/** Every duel verb: base damage dealt and stamina change (negative = cost). */
export const CARDS = {
  cut: { id: 'cut', name: 'CUT', deal: 6, sta: -3 },
  brace: { id: 'brace', name: 'BRACE-STEP', deal: 2, sta: 2 },
  shove: { id: 'shove', name: 'SHOVE', deal: 1, sta: -2 },
  anchor: { id: 'anchor', name: 'ANCHOR', deal: 3, sta: -2, gear: 'axe' },
  kick: { id: 'kick', name: 'KICK', deal: 3, sta: -3, gear: 'crampons' },
  lasso: { id: 'lasso', name: 'LASSO', deal: 0, sta: -3, gear: 'rope' },
  flare: { id: 'flare', name: 'FLARE', deal: 2, sta: -4, gear: 'lantern' },
  vanish: { id: 'vanish', name: 'VANISH', deal: 0, sta: -2, gear: 'cloak' },
  feint: { id: 'feint', name: 'FEINT', deal: 0, sta: -1 },
};

export function cheb(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** The four rows of the duel panel: CUT, BRACE-STEP, SHOVE and the chosen gear verb (FEINT without gear). */
export function slotCards(player, verbIndex = 0) {
  const verbs = gearVerbs(player);
  return ['cut', 'brace', 'shove', verbs[((verbIndex % verbs.length) + verbs.length) % verbs.length]];
}

function occupied(ctx, x, y) {
  return ctx.others.some((o) => !o.dead && o.x === x && o.y === y);
}

/** How safe a tile is to stand on against this intent: brush is cover, ice is a slip without crampons, rock at your back hurts a knock. */
function footing(ctx, tile, it, x, y) {
  if (!tile) return -9;
  let s = 1;
  if (tile.t === 'brush') s = it.ranged ? 5 : 2;
  else if (tile.t === 'ice') s = ctx.player.gear.includes('crampons') ? 1 : -2;
  else if (tile.t === 'scree') s = 0;
  if (it.knock) {
    const b = ctx.beast;
    const kx = x + Math.sign(x - b.x);
    const ky = y + Math.sign(y - b.y);
    if (!playerCanEnter(ctx.region, kx, ky, ctx.player.gear)) s -= 2;
  }
  return s;
}

/** BRACE-STEP picks the safest tile still beside the beast (or holds ground); the same pick every time. */
export function braceStep(ctx, it) {
  const p = ctx.player;
  const b = ctx.beast;
  let best = { x: p.x, y: p.y };
  let bestScore = footing(ctx, tileAt(ctx.region, p.x, p.y), it, p.x, p.y) + 0.5;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    const x = p.x + dx;
    const y = p.y + dy;
    if (x === b.x && y === b.y) continue;
    if (!playerCanEnter(ctx.region, x, y, p.gear) || occupied(ctx, x, y)) continue;
    const t = tileAt(ctx.region, x, y);
    if (t.t === 'alt' || t.t === 'gate') continue;
    if (cheb({ x, y }, b) > 1) continue;
    const s = footing(ctx, t, it, x, y);
    if (s > bestScore) {
      bestScore = s;
      best = { x, y };
    }
  }
  const tile = tileAt(ctx.region, best.x, best.y);
  const moved = best.x !== p.x || best.y !== p.y;
  const where = { brush: 'BRUSH COVER', ice: 'ICE', scree: 'SCREE' }[tile.t] || 'FIRM GROUND';
  return { pos: best, word: moved ? `STEP TO ${where}` : 'HOLD GROUND' };
}

/** SHOVE: push the beast one tile straight away from you; the tile it lands on decides what happens. */
export function pushBeast(ctx) {
  const p = ctx.player;
  const b = ctx.beast;
  const dx = Math.sign(b.x - p.x);
  const dy = Math.sign(b.y - p.y);
  const t1 = { x: b.x + dx, y: b.y + dy };
  const tile = tileAt(ctx.region, t1.x, t1.y);
  if (tile && tile.t === 'drop') return { kind: 'fell', to: t1, extra: 0 };
  if (!tile || !beastCanEnter(ctx.region, t1.x, t1.y) || occupied(ctx, t1.x, t1.y)) return { kind: 'slam', to: { x: b.x, y: b.y }, extra: 2 };
  if (tile.t === 'ice') {
    let pos = t1;
    let n = 1;
    while (n < 3) {
      const nx = { x: pos.x + dx, y: pos.y + dy };
      const nt = tileAt(ctx.region, nx.x, nx.y);
      if (nt && nt.t === 'drop') return { kind: 'fell', to: nx, extra: 0 };
      if (nt && nt.t === 'ice' && beastCanEnter(ctx.region, nx.x, nx.y) && !occupied(ctx, nx.x, nx.y)) {
        pos = nx;
        n++;
      } else break;
    }
    return { kind: 'slide', to: pos, extra: 2 * n, n };
  }
  if (tile.t === 'scree') return { kind: 'tumble', to: t1, extra: 3 };
  if (tile.t === 'brush') return { kind: 'brush', to: t1, extra: 0 };
  return { kind: 'knock', to: t1, extra: 0 };
}

/**
 * Prices one card in the current duel state. Pure: reads ctx, returns the outcome; nothing changes until
 * applyOutcome(). The forecast rows and the turn that plays them both come from here.
 */
export function resolveCard(ctx, id) {
  const p = ctx.player;
  const b = ctx.beast;
  const it = currentIntent(b);
  const def = CARDS[id];
  const o = {
    id, name: def.name, available: true, deal: 0, take: 0, sta: def.sta, drain: 0, heal: 0, lootHp: 0,
    killed: false, fell: false, cancel: false, vanish: false, endsDuel: false, words: [],
    player: { x: p.x, y: p.y }, beast: { x: b.x, y: b.y }, hidden: !!ctx.dark, intent: it.name,
  };
  if (p.sta + def.sta < 0) {
    o.available = false;
    o.sta = 0;
    o.words.push(`TOO TIRED: NEEDS ${-def.sta} STA`);
    return o;
  }
  let dealt = def.deal;
  let mod = 0;
  let half = false;
  let outOfReach = false;
  let runUp = false;
  let noKnock = false;
  let noSlip = false;

  switch (id) {
    case 'cut':
      break;
    case 'brace': {
      const step = braceStep(ctx, it);
      o.player = step.pos;
      mod -= 2;
      o.words.push(step.word, 'BRACED -2 HIT');
      break;
    }
    case 'shove':
    case 'kick': {
      if (id === 'kick') {
        noSlip = true;
        o.words.push('CRAMPON KICK');
      }
      const push = pushBeast(ctx);
      if (push.kind === 'fell') {
        o.fell = true;
        o.beast = push.to;
        o.words.push('IT FALLS OFF THE EDGE', 'LOSE THE LOOT');
      } else if (push.kind === 'slam') {
        dealt += 2;
        o.words.push('BLOCKED: SLAMMED INTO ROCK +2');
      } else if (push.kind === 'slide') {
        dealt += push.extra;
        o.beast = push.to;
        o.words.push(`IT SLIDES ON ICE ${push.n}: +${push.extra}`);
        if (!it.ranged) outOfReach = true;
      } else if (push.kind === 'tumble') {
        dealt += push.extra;
        o.beast = push.to;
        o.cancel = true;
        o.words.push('TUMBLES ON SCREE: +3', 'NO ATTACK');
      } else if (push.kind === 'brush') {
        half = true;
        if (it.ranged) o.beast = push.to;
        o.words.push('INTO BRUSH: ITS HIT HALVED');
      } else {
        if (it.ranged) {
          o.beast = push.to;
          o.words.push('KNOCKED 1');
        } else if (it.charge) {
          runUp = true;
          o.words.push('KNOCKED 1: RUN-UP +2');
        } else {
          mod -= 1;
          o.words.push('KNOCKED 1: LUNGES BACK -1');
        }
      }
      break;
    }
    case 'anchor':
      mod -= 3;
      noKnock = true;
      o.words.push('AXE IN: -3 HIT, NO KNOCK');
      break;
    case 'lasso':
      o.cancel = true;
      o.words.push(`ROPED: IT LOSES ${it.name}`);
      break;
    case 'flare':
      o.cancel = true;
      o.words.push(`BLINDED: ${it.name} CANCELLED`);
      break;
    case 'vanish':
      o.cancel = true;
      o.vanish = true;
      o.words.push('LEAVE THE DUEL', 'LOSE THE LOOT');
      break;
    case 'feint':
      if (it.dmg >= 5) {
        o.cancel = true;
        dealt = 2;
        o.words.push(`HEAVY ${it.name}: DODGE, COUNTER 2`);
      } else {
        mod += 2;
        o.words.push(`LIGHT ${it.name}: PUNISHED +2`);
      }
      break;
    default:
      break;
  }

  if (o.fell) {
    o.killed = true;
    o.deal = b.hp;
  } else if (dealt >= b.hp) {
    o.killed = true;
    o.deal = b.hp;
    o.lootHp = Math.min(LOOT_HP, p.maxHp - p.hp);
    o.words.unshift('KILLS IT FIRST: TAKE 0');
    o.words.push(`LOOT +${LOOT_HP} HP`);
  } else {
    o.deal = dealt;
    if (id === 'cut') o.words.unshift(`LEAVES IT AT ${b.hp - dealt} HP`);
    if (!o.cancel) {
      let dmg = it.dmg;
      if (outOfReach) {
        dmg = 0;
        o.words.push('OUT OF REACH');
      } else {
        if (runUp) dmg += 2;
        dmg += mod;
        const pt = tileAt(ctx.region, o.player.x, o.player.y);
        if (pt.t === 'ice' && !p.gear.includes('crampons') && !noSlip && dmg > 0) {
          dmg += 2;
          o.words.push('YOU SLIP ON ICE +2');
        }
        if (it.ranged && pt.t === 'brush') {
          dmg = Math.floor(dmg / 2);
          o.words.push('COVER HALVES IT');
        }
        if (half) dmg = Math.floor(dmg / 2);
        dmg = Math.max(0, dmg);
        if (it.knock && !noKnock) {
          const kx = o.player.x + Math.sign(o.player.x - o.beast.x);
          const ky = o.player.y + Math.sign(o.player.y - o.beast.y);
          const kt = tileAt(ctx.region, kx, ky);
          if (kt && kt.t !== 'alt' && kt.t !== 'gate' && playerCanEnter(ctx.region, kx, ky, p.gear) && !occupied(ctx, kx, ky)) {
            o.player = { x: kx, y: ky };
            o.words.push('KNOCKS YOU BACK 1');
          } else {
            dmg += 2;
            o.words.push('SLAMS YOU INTO ROCK +2');
          }
        }
        o.drain = Math.min(it.drain, Math.max(0, p.sta + o.sta));
        if (it.drain) o.words.push(`DRAINS ${it.drain} STA`);
        o.heal = Math.min(it.heal, b.maxHp - (b.hp - dealt));
        if (it.heal) o.words.push(`IT HEALS +${it.heal}`);
      }
      o.take = dmg;
    }
  }
  if (o.vanish) o.endsDuel = true;
  else if (o.killed) o.endsDuel = true;
  else if (cheb(o.player, o.beast) > 1) {
    o.endsDuel = true;
    o.words.push('BREAKS CONTACT');
  }
  if (o.take >= p.hp && o.available) o.words.unshift('LETHAL');
  return o;
}

/** The four forecast rows for the duel panel, in slot order. */
export function forecast(ctx, verbIndex = 0) {
  return slotCards(ctx.player, verbIndex).map((id) => resolveCard(ctx, id));
}

/** Pays an outcome: the only place a duel changes HP, stamina, positions and the beast's cycle. */
export function applyOutcome(ctx, o) {
  const p = ctx.player;
  const b = ctx.beast;
  if (!o.available) return;
  p.sta = Math.max(0, Math.min(p.maxSta, p.sta + o.sta - o.drain));
  p.hp = Math.min(p.maxHp, p.hp - o.take + o.lootHp);
  p.x = o.player.x;
  p.y = o.player.y;
  b.x = o.beast.x;
  b.y = o.beast.y;
  b.hp = Math.min(b.maxHp, b.hp - o.deal + o.heal);
  if (o.killed) {
    b.hp = 0;
    b.dead = true;
  }
  b.phase += 1;
  if (o.vanish) b.dazed = 4;
}

/**
 * The price of an outcome as one number: damage dealt (x1.6), a kill (+6), loot, damage taken (x1.5),
 * stamina (x0.4). A lethal hit is -100. Used by the no-dominant-card test and by the autopilot.
 */
export function cardValue(o, ctx) {
  if (!o.available) return -Infinity;
  let v = o.deal * 1.6 + (o.killed ? 6 : 0) + o.lootHp * 0.5 - o.take * 1.5 + o.sta * 0.4 - o.drain * 0.4 - o.heal * 0.8;
  if (o.vanish) v -= 4;
  if (o.take >= ctx.player.hp) v -= 100;
  return v;
}
