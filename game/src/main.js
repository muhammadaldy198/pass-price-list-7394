// main.js: browser entry: reads ?seed and ?shot, builds or stages the run, draws it and marks body[data-ready].
import { newGame, DEFAULT_SEED } from './game.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { parseSeed } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = parseSeed(params.get('seed'), DEFAULT_SEED);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
let state = shot ? stageShot(Number(shot), seed) : newGame(seed);
let hits = { rows: [], map: { x: 0, y: 0, tw: 1, th: 1 } };

function redraw() {
  hits = render(g, state);
}

attachInput(canvas, {
  state: () => state,
  hits: () => hits,
  redraw,
  restart(newSeed) {
    state = newGame(newSeed);
    const url = new URL(location.href);
    url.searchParams.set('seed', String(newSeed));
    url.searchParams.delete('shot');
    history.replaceState(null, '', url);
  },
});

redraw();
document.body.dataset.ready = '1';
