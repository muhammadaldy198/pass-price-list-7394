// canvas.js: the shared drawing kit: screen layout, palette, monospace text, bars, boxes and word wrap.

export const SCREEN_W = 1280;
export const SCREEN_H = 720;

/** Where everything sits on the 1280x720 canvas. */
export const LAYOUT = {
  bannerH: 50,
  questY: 50,
  questH: 42,
  stripY: 96,
  stripH: 62,
  mapX: 8,
  mapY: 162,
  tileW: 46,
  tileH: 42,
  panelX: 756,
  panelY: 96,
  panelW: 516,
  panelH: 528,
  gearY: 628,
  gearH: 52,
  footY: 684,
};

export const COLORS = {
  bg: '#121821',
  panel: '#1a222e',
  panelEdge: '#34404f',
  ink: '#ece6d6',
  soft: '#b9c0c9',
  dim: '#6c7686',
  amber: '#ffb43c',
  red: '#ff5547',
  green: '#68e070',
  blue: '#5cb6ff',
  gold: '#ffd75a',
  violet: '#d58cff',
  orange: '#ff8a3c',
};

export const FONT = '"DejaVu Sans Mono", Menlo, Consolas, monospace';

export function font(size, bold = true) {
  return `${bold ? 'bold ' : ''}${size}px ${FONT}`;
}

/** Draws text and returns its width. */
export function text(g, s, x, y, size, color, opts = {}) {
  g.font = font(size, opts.bold !== false);
  g.fillStyle = color;
  g.textAlign = opts.align || 'left';
  g.textBaseline = opts.base || 'alphabetic';
  g.fillText(s, x, y);
  return g.measureText(s).width;
}

export function measure(g, s, size, bold = true) {
  g.font = font(size, bold);
  return g.measureText(s).width;
}

/** Largest font size (down to `min`) at which `s` fits in `maxW`. */
export function fitSize(g, s, maxW, size, min = 15) {
  let z = size;
  while (z > min && measure(g, s, z) > maxW) z--;
  return z;
}

export function box(g, x, y, w, h, fill, stroke, lw = 2) {
  if (fill) {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
  }
}

export function bar(g, x, y, w, h, frac, fill, back = '#2a313c') {
  g.fillStyle = back;
  g.fillRect(x, y, w, h);
  g.fillStyle = fill;
  g.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  g.strokeStyle = '#000000';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** Splits text into lines no wider than maxW at the given size. */
export function wrap(g, s, maxW, size) {
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (measure(g, t, size) > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

export function rgb(c) {
  return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
}
