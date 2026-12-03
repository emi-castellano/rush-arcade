/** Hand-placed scenery for every land: lakes, ruins, flower fields and other corners worth exploring. */
import { AREAS } from './config';
import { mulberry } from './world-rng';

export type Solid =
  | { k: 'e'; x: number; y: number; rx: number; ry: number }
  | { k: 'r'; x: number; y: number; w: number; h: number };

export interface Theme {
  stone: string;
  top: string;
  floor: string;
}

export interface Piece {
  /** 'ground' pieces are painted under everything; 'tall' ones are depth-sorted with actors. */
  layer: 'ground' | 'tall';
  /** Sort key for tall pieces (the y of their base). */
  y: number;
  x: number;
  area: number;
  /** Radius that resources and enemies stay out of. */
  keep: number;
  solids: Solid[];
  draw: (g: CanvasRenderingContext2D, t: number) => void;
}

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#2b1d2e';

const oval = (g: G, x: number, y: number, rx: number, ry: number, fill: string, line = 0, rot = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
};
const poly = (g: G, pts: number[], fill: string, line = 3) => {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
};
const shade = (g: G, x: number, y: number, rx: number) => oval(g, x, y, rx, rx * 0.38, 'rgba(30,15,40,0.22)');

// ------------------------------------------------------------------ builders

function lake(area: number, lx: number, ly: number, rx: number, ry: number, style: 'water' | 'oasis' | 'ice' | 'lava', seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const rim = { water: '#c9b48a', oasis: '#e9d08f', ice: '#f4fbff', lava: '#3a2a38' }[style];
  const body = { water: '#4fb6e6', oasis: '#3fc4c8', ice: '#a7dcf2', lava: '#ff5a1f' }[style];
  const deep = { water: '#3a9bd0', oasis: '#2aa6ae', ice: '#8ec9e6', lava: '#d93a14' }[style];
  const glint = { water: '#d9f3ff', oasis: '#d9fbf8', ice: '#ffffff', lava: '#ffd36b' }[style];
  const bits = Array.from({ length: 9 }, () => ({ a: rnd() * TAU, d: 0.25 + rnd() * 0.6, s: 0.6 + rnd() * 0.8, p: rnd() * 6 }));
  const edge = Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * TAU, r: 0.9 + rnd() * 0.2, s: 4 + rnd() * 6 }));
  return {
    layer: 'ground', y, x, area, keep: Math.max(rx, ry) + 70,
    solids: [{ k: 'e', x, y, rx: rx * 0.92, ry: ry * 0.88 }],
    draw: (g, t) => {
      oval(g, x, y + 8, rx + 22, ry + 20, 'rgba(30,15,40,0.15)');
      oval(g, x, y, rx + 16, ry + 13, rim, 4);
      for (const e of edge) oval(g, x + Math.cos(e.a) * (rx + 16) * e.r, y + Math.sin(e.a) * (ry + 13) * e.r, e.s, e.s * 0.7, style === 'lava' ? '#5b4155' : rim, 2);
      oval(g, x, y, rx, ry, body, 3);
      oval(g, x, y + ry * 0.12, rx * 0.78, ry * 0.7, deep);
      if (style === 'lava') {
        g.save();
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, TAU);
        g.clip();
        for (const b of bits) {
          const wob = Math.sin(t * 2 + b.p);
          oval(g, x + Math.cos(b.a) * rx * b.d, y + Math.sin(b.a) * ry * b.d, (10 + wob * 3) * b.s, (6 + wob * 2) * b.s, '#ffb02e');
          oval(g, x + Math.cos(b.a + 2) * rx * b.d * 0.8, y + Math.sin(b.a + 2) * ry * b.d * 0.8, 5 * b.s, 3 * b.s, '#fff2a8');
        }
        g.restore();
        return;
      }
      if (style === 'ice') {
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = 2;
        for (const b of bits) {
          g.beginPath();
          g.moveTo(x + Math.cos(b.a) * rx * b.d, y + Math.sin(b.a) * ry * b.d);
          g.lineTo(x + Math.cos(b.a + 0.5) * rx * (b.d + 0.25), y + Math.sin(b.a + 0.5) * ry * (b.d + 0.25));
          g.stroke();
        }
        return;
      }
      g.strokeStyle = glint;
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      for (const b of bits) {
        const px = x + Math.cos(b.a) * rx * b.d * 0.9;
        const py = y + Math.sin(b.a) * ry * b.d * 0.9;
        const w = (10 + Math.sin(t * 1.6 + b.p) * 4) * b.s;
        g.globalAlpha = 0.55 + Math.sin(t * 1.6 + b.p) * 0.3;
        g.beginPath();
        g.moveTo(px - w, py);
        g.quadraticCurveTo(px, py - 4, px + w, py);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (style === 'water') {
        // lily pads and a flower
        for (const [i, b] of bits.slice(0, 4).entries()) {
          const px = x + Math.cos(b.a + 1) * rx * 0.6;
          const py = y + Math.sin(b.a + 1) * ry * 0.55;
          oval(g, px, py, 14, 8, '#3fa34d', 2);
          if (i === 1) oval(g, px, py - 3, 5, 4, '#ffb3d1', 1.5);
        }
      }
    },
  };
}

function flowers(area: number, lx: number, ly: number, r: number, palette: string[], seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const n = Math.round(r * 0.55);
  const bloom = Array.from({ length: n }, () => {
    const ang = rnd() * TAU;
    const d = Math.sqrt(rnd()) * r;
    return { x: x + Math.cos(ang) * d, y: y + Math.sin(ang) * d * 0.65, c: palette[Math.floor(rnd() * palette.length)], s: 0.8 + rnd() * 0.7, p: rnd() * 6 };
  });
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g, t) => {
      oval(g, x, y, r * 1.1, r * 0.78, 'rgba(60,140,60,0.18)');
      for (const b of bloom) {
        const sway = Math.sin(t * 1.5 + b.p) * 1.5;
        g.strokeStyle = '#3f9a45';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(b.x, b.y);
        g.lineTo(b.x + sway, b.y - 9 * b.s);
        g.stroke();
        for (let k = 0; k < 5; k++) oval(g, b.x + sway + Math.cos((k / 5) * TAU) * 3.6 * b.s, b.y - 9 * b.s + Math.sin((k / 5) * TAU) * 3.6 * b.s, 3 * b.s, 3 * b.s, b.c);
        oval(g, b.x + sway, b.y - 9 * b.s, 2.2 * b.s, 2.2 * b.s, '#ffd23f');
      }
    },
  };
}

function floor(area: number, lx: number, ly: number, w: number, h: number, th: Theme, seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const cols = Math.round(w / 46);
  const rows = Math.round(h / 40);
  const tiles: { x: number; y: number; on: boolean }[] = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (rnd() > 0.18) tiles.push({ x: x - w / 2 + (i * w) / cols, y: y - h / 2 + (j * h) / rows, on: (i + j) % 2 === 0 });
  return {
    layer: 'ground', y, x, area, keep: Math.max(w, h) / 2 + 30, solids: [],
    draw: (g) => {
      for (const q of tiles) {
        g.fillStyle = q.on ? th.floor : th.top;
        g.globalAlpha = 0.9;
        g.fillRect(q.x + 1, q.y + 1, w / cols - 2, h / rows - 2);
      }
      g.globalAlpha = 1;
    },
  };
}

function wall(area: number, lx: number, ly: number, w: number, h: number, th: Theme, seed: number, height = 46): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const n = Math.max(2, Math.round(w / 30));
  const tops = Array.from({ length: n }, () => rnd() * 0.7);
  return {
    layer: 'tall', y: y + h, x, area, keep: 0,
    solids: [{ k: 'r', x, y, w, h }],
    draw: (g) => {
      shade(g, x + w / 2, y + h + 4, w * 0.55);
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const hh = height * (1 - tops[i] * 0.55);
        g.beginPath();
        g.rect(x + i * bw, y + h - hh, bw + 0.5, hh);
        g.fillStyle = i % 2 ? th.stone : th.top;
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = INK;
        g.stroke();
        g.fillStyle = th.top;
        g.fillRect(x + i * bw + 1, y + h - hh - 7, bw - 2, 8);
        g.strokeRect(x + i * bw + 1, y + h - hh - 7, bw - 2, 8);
      }
    },
  };
}

function pillar(area: number, lx: number, ly: number, r: number, H: number, th: Theme, broken = false, seed = 1): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const jag = [rnd(), rnd(), rnd(), rnd()];
  return {
    layer: 'tall', y, x, area, keep: r + 30,
    solids: [{ k: 'e', x, y, rx: r, ry: r * 0.55 }],
    draw: (g) => {
      shade(g, x, y + 4, r * 1.7);
      oval(g, x, y, r * 1.1, r * 0.5, th.top, 2.5);
      g.beginPath();
      g.rect(x - r, y - H, r * 2, H);
      g.fillStyle = th.stone;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = INK;
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = 2;
      for (const f of [-0.4, 0.2]) {
        g.beginPath();
        g.moveTo(x + r * f, y - H + 6);
        g.lineTo(x + r * f, y - 4);
        g.stroke();
      }
      if (broken) {
        poly(g, [x - r - 1, y - H, x - r * 0.5, y - H - 10 * jag[0] - 4, x, y - H - 4, x + r * 0.4, y - H - 14 * jag[1] - 4, x + r + 1, y - H], th.top, 2.5);
      } else {
        oval(g, x, y - H, r * 1.2, r * 0.55, th.top, 2.5);
      }
    },
  };
}

function rubble(area: number, lx: number, ly: number, th: Theme, seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const rocks = Array.from({ length: 4 }, () => ({ dx: (rnd() - 0.5) * 50, dy: (rnd() - 0.5) * 18, s: 5 + rnd() * 7 }));
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g) => { for (const r of rocks) oval(g, x + r.dx, y + r.dy, r.s, r.s * 0.65, th.top, 2); },
  };
}

function ruins(area: number, lx: number, ly: number, th: Theme, seed: number): Piece[] {
  return [
    floor(area, lx, ly, 400, 260, th, seed),
    wall(area, lx - 190, ly - 130, 140, 24, th, seed + 1),
    wall(area, lx + 50, ly - 130, 140, 24, th, seed + 2),
    wall(area, lx - 200, ly - 106, 22, 120, th, seed + 3, 40),
    pillar(area, lx - 190, ly - 130, 26, 90, th, true, seed + 4),
    pillar(area, lx + 190, ly - 130, 26, 110, th, false, seed + 5),
    pillar(area, lx - 120, ly + 100, 15, 62, th, true, seed + 6),
    pillar(area, lx + 120, ly + 100, 15, 76, th, false, seed + 7),
    rubble(area, lx + 20, ly - 90, th, seed + 8),
    rubble(area, lx - 60, ly + 130, th, seed + 9),
    rubble(area, lx + 170, ly + 20, th, seed + 10),
  ];
}

function boulders(area: number, lx: number, ly: number, colors: [string, string], seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const rocks = Array.from({ length: 4 }, (_, i) => ({ dx: (i - 1.5) * 34 + (rnd() - 0.5) * 12, dy: (rnd() - 0.5) * 22, r: 16 + rnd() * 14 }));
  return {
    layer: 'tall', y: y + 14, x, area, keep: 90,
    solids: rocks.map((r) => ({ k: 'e', x: x + r.dx, y: y + r.dy, rx: r.r * 0.85, ry: r.r * 0.55 }) as Solid),
    draw: (g) => {
      for (const r of [...rocks].sort((p, q) => p.dy - q.dy)) {
        shade(g, x + r.dx, y + r.dy + r.r * 0.55, r.r * 1.2);
        oval(g, x + r.dx, y + r.dy - r.r * 0.3, r.r, r.r * 0.8, colors[0], 3);
        oval(g, x + r.dx - r.r * 0.25, y + r.dy - r.r * 0.55, r.r * 0.5, r.r * 0.3, colors[1]);
      }
    },
  };
}

function mushrooms(area: number, lx: number, ly: number, seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const ms = Array.from({ length: 7 }, (_, i) => ({ x: x + Math.cos((i / 7) * TAU) * 55, y: y + Math.sin((i / 7) * TAU) * 34, s: 0.7 + rnd() * 0.6 }));
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g) => {
      oval(g, x, y, 64, 42, 'rgba(70,150,70,0.25)');
      for (const m of ms) {
        g.fillStyle = '#f6efe2';
        g.fillRect(m.x - 3 * m.s, m.y - 8 * m.s, 6 * m.s, 9 * m.s);
        oval(g, m.x, m.y - 9 * m.s, 9 * m.s, 6 * m.s, '#ef4d5a', 2);
        oval(g, m.x - 3 * m.s, m.y - 11 * m.s, 1.8 * m.s, 1.4 * m.s, '#fff');
        oval(g, m.x + 3 * m.s, m.y - 9 * m.s, 1.5 * m.s, 1.2 * m.s, '#fff');
      }
    },
  };
}

function stonePath(area: number, pts: [number, number][], color: string, seed: number): Piece {
  const a = AREAS[area];
  const rnd = mulberry(seed);
  const stones: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let d = 0; d < len; d += 34) {
      stones.push({ x: a.x + x0 + ((x1 - x0) * d) / len + (rnd() - 0.5) * 16, y: a.y + y0 + ((y1 - y0) * d) / len + (rnd() - 0.5) * 16, r: 9 + rnd() * 5 });
    }
  }
  return {
    layer: 'ground', y: a.y + pts[0][1], x: a.x + pts[0][0], area, keep: 0, solids: [],
    draw: (g) => { for (const s of stones) { oval(g, s.x, s.y, s.r * 1.3, s.r, color); oval(g, s.x, s.y - 1, s.r * 0.9, s.r * 0.6, 'rgba(255,255,255,0.25)'); } },
  };
}

// --- desert / snow / lava props

function palm(area: number, lx: number, ly: number, lean: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 40,
    solids: [{ k: 'e', x, y, rx: 9, ry: 6 }],
    draw: (g, t) => {
      shade(g, x, y + 3, 24);
      const topX = x + lean * 26;
      const topY = y - 96;
      g.strokeStyle = INK;
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + lean * 4, y - 55, topX, topY);
      g.stroke();
      g.strokeStyle = '#a8703d';
      g.lineWidth = 9;
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * TAU + Math.sin(t * 1.2 + i) * 0.05;
        const ex = topX + Math.cos(ang) * 46;
        const ey = topY + Math.sin(ang) * 22 + 12;
        g.beginPath();
        g.moveTo(topX, topY);
        g.quadraticCurveTo(topX + Math.cos(ang) * 24, topY - 20 + Math.sin(ang) * 6, ex, ey);
        g.lineWidth = 9;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = 5;
        g.strokeStyle = i % 2 ? '#3e9b6b' : '#58bb86';
        g.stroke();
      }
      oval(g, topX - 4, topY + 4, 5, 5, '#7b4a28', 2);
      oval(g, topX + 5, topY + 6, 5, 5, '#7b4a28', 2);
    },
  };
}

function pyramid(area: number, lx: number, ly: number, s: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 190 * s,
    solids: [{ k: 'e', x, y: y - 14 * s, rx: 118 * s, ry: 36 * s }],
    draw: (g) => {
      shade(g, x + 10, y + 6, 150 * s);
      const w = 128 * s;
      const hgt = 140 * s;
      poly(g, [x - w, y, x - 18 * s, y - hgt, x + 6 * s, y - hgt + 10 * s, x + 4 * s, y], '#e3b86a', 3);
      poly(g, [x + 4 * s, y, x + 6 * s, y - hgt + 10 * s, x - 18 * s, y - hgt, x + w, y], '#c58f46', 3);
      g.strokeStyle = 'rgba(80,40,10,0.35)';
      g.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        const f = i / 5;
        g.beginPath();
        g.moveTo(x - w * (1 - f) - 10 * s * f, y - hgt * f);
        g.lineTo(x + w * (1 - f) + 10 * s * f, y - hgt * f);
        g.stroke();
      }
      // doorway
      poly(g, [x - 16 * s, y, x - 16 * s, y - 28 * s, x + 16 * s, y - 28 * s, x + 16 * s, y], '#3a2430', 3);
      oval(g, x, y - 140 * s + 6 * s, 10 * s, 4 * s, '#f2d28b', 2);
    },
  };
}

function bones(area: number, lx: number, ly: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g) => {
      g.strokeStyle = '#f4ecd8';
      g.lineWidth = 5;
      g.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.ellipse(x + i * 12, y, 6, 20 - Math.abs(i) * 3, 0, 0, TAU);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(x - 36, y);
      g.lineTo(x + 36, y);
      g.stroke();
      oval(g, x + 52, y - 2, 13, 11, '#f4ecd8', 2.5);
      oval(g, x + 48, y - 4, 3, 3.5, INK);
      oval(g, x + 56, y - 4, 3, 3.5, INK);
    },
  };
}

function dunes(area: number, lx: number, ly: number, w: number, c: [string, string]): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g) => {
      oval(g, x, y, w, w * 0.28, c[0]);
      oval(g, x - w * 0.15, y - w * 0.05, w * 0.7, w * 0.18, c[1]);
      oval(g, x + w * 0.35, y + w * 0.1, w * 0.4, w * 0.1, c[0]);
    },
  };
}

function igloo(area: number, lx: number, ly: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 110,
    solids: [{ k: 'e', x, y: y - 6, rx: 62, ry: 26 }],
    draw: (g) => {
      shade(g, x, y + 4, 80);
      g.beginPath();
      g.ellipse(x, y, 66, 62, 0, Math.PI, TAU);
      g.closePath();
      g.fillStyle = '#f2fbff';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.stroke();
      g.strokeStyle = '#b9d6ea';
      g.lineWidth = 2;
      for (let r = 1; r <= 3; r++) {
        g.beginPath();
        g.ellipse(x, y, 66, 62 * (r / 3.2), 0, Math.PI, TAU);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(x, y - 62);
      g.lineTo(x, y);
      g.stroke();
      g.beginPath();
      g.ellipse(x, y, 22, 26, 0, Math.PI, TAU);
      g.closePath();
      g.fillStyle = '#3a2b45';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.stroke();
      oval(g, x, y + 2, 26, 7, '#e3f2fa', 2.5);
    },
  };
}

function snowman(area: number, lx: number, ly: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 30,
    solids: [{ k: 'e', x, y, rx: 14, ry: 8 }],
    draw: (g) => {
      shade(g, x, y + 4, 24);
      oval(g, x, y - 12, 18, 16, '#fff', 3);
      oval(g, x, y - 38, 13, 12, '#fff', 3);
      oval(g, x - 4, y - 41, 2, 2, INK);
      oval(g, x + 4, y - 41, 2, 2, INK);
      poly(g, [x, y - 37, x + 14, y - 34, x, y - 32], '#ff8a3d', 2);
      g.fillStyle = '#e0567a';
      g.fillRect(x - 13, y - 29, 26, 6);
      oval(g, x, y - 14, 2, 2, INK);
      oval(g, x, y - 6, 2, 2, INK);
    },
  };
}

function crystal(area: number, lx: number, ly: number, h: number, color: [string, string]): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 60,
    solids: [{ k: 'e', x, y, rx: 20, ry: 10 }],
    draw: (g, t) => {
      shade(g, x, y + 4, 34);
      g.globalAlpha = 0.25 + Math.sin(t * 2 + x) * 0.08;
      oval(g, x, y - h * 0.4, h * 0.45, h * 0.5, color[1]);
      g.globalAlpha = 1;
      poly(g, [x - 22, y, x - 14, y - h * 0.55, x - 6, y - h * 0.3, x, y - h, x + 8, y - h * 0.35, x + 22, y - h * 0.5, x + 24, y], color[0], 3);
      poly(g, [x, y - h, x + 8, y - h * 0.35, x + 4, y], color[1], 2);
    },
  };
}

function spire(area: number, lx: number, ly: number, h: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 60,
    solids: [{ k: 'e', x, y, rx: 20, ry: 10 }],
    draw: (g, t) => {
      shade(g, x, y + 4, 36);
      poly(g, [x - 24, y, x - 12, y - h * 0.6, x - 3, y - h, x + 6, y - h * 0.55, x + 24, y], '#2e2236', 3);
      poly(g, [x - 3, y - h, x + 6, y - h * 0.55, x + 24, y, x + 2, y], '#46344f', 2.5);
      g.strokeStyle = `rgba(255,140,50,${0.6 + Math.sin(t * 3 + x) * 0.25})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x - 10, y - 4);
      g.lineTo(x - 6, y - h * 0.35);
      g.lineTo(x - 9, y - h * 0.6);
      g.stroke();
    },
  };
}

function vent(area: number, lx: number, ly: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'ground', y, x, area, keep: 0, solids: [],
    draw: (g, t) => {
      oval(g, x, y, 30, 14, '#2e2236', 3);
      oval(g, x, y, 20, 8, `rgba(255,${120 + Math.sin(t * 4 + x) * 40},40,1)`);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.8 + i / 3) % 1;
        g.globalAlpha = 1 - ph;
        oval(g, x + Math.sin(ph * 6 + i) * 6, y - ph * 46, 5 * (1 - ph) + 2, 5 * (1 - ph) + 2, '#ffb02e');
      }
      g.globalAlpha = 1;
    },
  };
}

// ------------------------------------------------------------------ layout

const MEADOW: Theme = { stone: '#aeb4c4', top: '#cfd5e3', floor: '#9aa3b5' };
const SNOWY: Theme = { stone: '#9ab6d2', top: '#dcecf8', floor: '#b9d6ea' };
const BURNT: Theme = { stone: '#4a3a52', top: '#6a566f', floor: '#3a2d42' };
const SAND: Theme = { stone: '#d9b06a', top: '#efd08e', floor: '#c99f58' };

export const PIECES: Piece[] = [
  // ---- 0: Giggle Meadow
  lake(0, 1000, 1180, 200, 120, 'water', 11),
  ...ruins(0, 300, 520, MEADOW, 100),
  stonePath(0, [[340, 1200], [330, 1000], [300, 840], [300, 700]], '#d9c9a3', 5),
  flowers(0, 650, 880, 110, ['#ff8fb8', '#fff', '#ffd23f', '#b48bff'], 21),
  flowers(0, 200, 1000, 90, ['#ff8fb8', '#ffffff'], 22),
  flowers(0, 1250, 420, 100, ['#ffd23f', '#7ec8ff', '#fff'], 23),
  flowers(0, 600, 200, 80, ['#b48bff', '#ff8fb8'], 24),
  flowers(0, 780, 1060, 60, ['#fff', '#ffd23f'], 25),
  boulders(0, 1000, 560, ['#9aa3b5', '#c3cad8'], 31),
  boulders(0, 150, 1400, ['#9aa3b5', '#c3cad8'], 32),
  mushrooms(0, 1400, 1450, 41),
  mushrooms(0, 560, 1380, 42),

  // ---- 1: Sizzle Sands
  lake(1, 400, 1150, 170, 100, 'oasis', 12),
  palm(1, 250, 1040, -1), palm(1, 560, 1060, 1), palm(1, 290, 1270, -0.6), palm(1, 520, 1280, 0.7),
  pyramid(1, 1150, 720, 1),
  pillar(1, 1010, 840, 17, 78, SAND, true, 200), pillar(1, 1290, 840, 17, 94, SAND, false, 201),
  rubble(1, 1100, 830, SAND, 202),
  bones(1, 350, 450), bones(1, 1250, 1050),
  dunes(1, 900, 980, 170, ['#e8bf68', '#f6d98f']),
  dunes(1, 200, 300, 140, ['#e8bf68', '#f6d98f']),
  dunes(1, 1350, 260, 150, ['#e8bf68', '#f6d98f']),
  boulders(1, 1000, 1400, ['#c98756', '#e6ab78'], 33),
  pillar(1, 140, 700, 16, 82, SAND, false, 203), pillar(1, 240, 700, 16, 58, SAND, true, 204),

  // ---- 2: Brrr Peaks
  lake(2, 800, 1000, 210, 120, 'ice', 13),
  igloo(2, 1250, 880), igloo(2, 1400, 990),
  snowman(2, 1150, 980), snowman(2, 1490, 1100), snowman(2, 560, 1300),
  crystal(2, 600, 420, 90, ['#7fd6ff', '#d4f3ff']), crystal(2, 660, 450, 60, ['#9be4ff', '#e8f9ff']),
  crystal(2, 1000, 560, 80, ['#7fd6ff', '#d4f3ff']), crystal(2, 180, 1250, 100, ['#a89bff', '#e0dcff']),
  dunes(2, 300, 300, 150, ['#f6fbff', '#ffffff']),
  dunes(2, 1050, 1300, 160, ['#f6fbff', '#ffffff']),
  boulders(2, 400, 1100, ['#8fb4d6', '#cbe3f7'], 34),
  ...ruins(2, 880, 280, SNOWY, 300),

  // ---- 3: Mount Ouchie
  lake(3, 800, 1150, 200, 110, 'lava', 14),
  ...ruins(3, 1150, 760, BURNT, 400),
  spire(3, 600, 900, 110), spire(3, 660, 930, 70), spire(3, 250, 1200, 120), spire(3, 1300, 1250, 100), spire(3, 900, 300, 90),
  vent(3, 500, 1100), vent(3, 1300, 500), vent(3, 200, 800),
  bones(3, 1050, 1400),
  boulders(3, 200, 300, ['#3a3140', '#5d4f66'], 35),
];

export const SOLIDS: Solid[] = PIECES.flatMap((p) => p.solids);
export const KEEP_OUT = PIECES.filter((p) => p.keep > 0).map((p) => ({ x: p.x, y: p.y, r: p.keep, area: p.area }));
