// input.js: keyboard and mouse: WASD/arrows move one tile per turn, 1-4 play duel rows, TAB swaps gear verb, . waits, R/N restart.
import { move, wait, playCard, cycleVerb } from './game.js';

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

/**
 * Wires the canvas. `api.state()` gives the live state, `api.restart(seed)` starts a run,
 * `api.redraw()` repaints and `api.hits()` returns the last frame's click targets.
 */
export function attachInput(canvas, api) {
  window.addEventListener('keydown', (e) => {
    const s = api.state();
    let acted = true;
    if (MOVES[e.code]) {
      if (s.mode === 'explore') move(s, ...MOVES[e.code]);
    } else if (/^Digit[1-4]$/.test(e.code) || /^Numpad[1-4]$/.test(e.code)) {
      playCard(s, Number(e.code.slice(-1)) - 1);
    } else if (e.code === 'Tab') {
      cycleVerb(s);
    } else if (e.code === 'Period' || e.code === 'NumpadDecimal') {
      wait(s);
    } else if (e.code === 'KeyR') {
      api.restart(s.seed);
    } else if (e.code === 'KeyN') {
      api.restart((Math.random() * 1e6) | 0);
    } else acted = false;
    if (acted) {
      e.preventDefault();
      api.redraw();
    }
  });

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const s = api.state();
    const hits = api.hits();
    if (s.mode === 'duel') {
      const row = hits.rows.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
      if (row) playCard(s, row.slot);
    } else if (s.mode === 'explore') {
      const m = hits.map;
      const tx = Math.floor((x - m.x) / m.tw);
      const ty = Math.floor((y - m.y) / m.th);
      const dx = tx - s.player.x;
      const dy = ty - s.player.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) move(s, dx, dy);
      else if (dx === 0 && dy === 0) wait(s);
    }
    api.redraw();
  });
}
