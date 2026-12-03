/** Hand-placed scenery for every land: lakes, ruins, flower fields and other corners worth exploring. */
import { AREAS, LS, SPAWN } from './config';
import { mulberry } from './world-rng';
import { darken, drawRock, lighten, oval as shadedOval, poly, shadow as shade } from './art';

const oval = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, line = 0, rot = 0) => shadedOval(g, x, y, rx, ry, fill, line, rot);

export type Solid =
  | { k: 'e'; x: number; y: number; rx: number; ry: number }
  | { k: 'r'; x: number; y: number; w: number; h: number };

export interface Theme {
  moss: string;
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
  /** Describes the 3D model that stands in for this piece. */
  tag?: { k: string; [key: string]: unknown };
  /** Standing inside heals the hero. */
  heal?: { r: number };
  /** Optional glow added by the lighting pass. */
  light?: { r: number; color: string; a: number; dy?: number };
}

const TAU = Math.PI * 2;
const INK = '#2b1d2e';


// ------------------------------------------------------------------ baking
// Static scenery is painted once into small offscreen canvases (at 2x) and then blitted.

interface Baked { c: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }
function bake(ox: number, oy: number, w: number, h: number, fn: (g: CanvasRenderingContext2D) => void, scale = 2): Baked {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.translate(-ox, -oy);
  g.lineJoin = 'round';
  fn(g);
  return { c, ox, oy, w, h };
}
const blit = (g: CanvasRenderingContext2D, b: Baked) => g.drawImage(b.c, b.ox, b.oy, b.w, b.h);
/** Lazily baked: the first draw paints, later ones just blit. */
function lazy(ox: number, oy: number, w: number, h: number, fn: (g: CanvasRenderingContext2D) => void) {
  let b: Baked | null = null;
  return (g: CanvasRenderingContext2D) => blit(g, (b ??= bake(ox, oy, w, h, fn)));
}

/** A smooth, lumpy outline: nothing in nature is a perfect ellipse. */
function blob(cx: number, cy: number, rx: number, ry: number, seed: number, k = 0.2) {
  const rnd = mulberry(seed);
  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU];
  const radius = (a: number) => 1 + k * 0.7 * Math.sin(2 * a + ph[0]) + k * 0.55 * Math.sin(3 * a + ph[1]) + k * 0.32 * Math.sin(5 * a + ph[2]) + k * 0.18 * Math.sin(7 * a + ph[3]);
  const pts: [number, number][] = [];
  const N = 56;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const r = radius(a);
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
  }
  return { pts, radius };
}
function smooth(g: CanvasRenderingContext2D, pts: [number, number][], scale = 1, cx = 0, cy = 0) {
  const p = pts.map(([x, y]) => [cx + (x - cx) * scale, cy + (y - cy) * scale]);
  const n = p.length;
  g.beginPath();
  g.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const a = p[i];
    const b = p[(i + 1) % n];
    g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  g.closePath();
}

// ------------------------------------------------------------------ lakes

function lake(area: number, lx: number, ly: number, rx: number, ry: number, style: 'water' | 'oasis' | 'ice' | 'lava', seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const { pts, radius } = blob(x, y, rx, ry, seed, 0.2);
  const pal = {
    water: { bank: '#9b7e52', wet: '#7d6340', rim: '#d9c9a0', shallow: '#7fd6ee', mid: '#4fb6e6', deep: '#2b86c4', glint: '#e8faff' },
    oasis: { bank: '#d6b46c', wet: '#b99650', rim: '#f0dca0', shallow: '#7ff0e0', mid: '#3fc4c8', deep: '#1f96a6', glint: '#e6fffb' },
    ice: { bank: '#c9deee', wet: '#a9c6dc', rim: '#ffffff', shallow: '#d8f2ff', mid: '#a7dcf2', deep: '#7ab8dc', glint: '#ffffff' },
    lava: { bank: '#2b1d28', wet: '#1c1119', rim: '#4a3544', shallow: '#ffb02e', mid: '#ff6a1f', deep: '#c92c10', glint: '#ffe08a' },
  }[style];
  // satellite ellipses that follow the outline, so you can't walk onto the water
  const solids: Solid[] = [{ k: 'e', x, y, rx: rx * 0.64, ry: ry * 0.64 }];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * TAU;
    const R = radius(ang);
    solids.push({ k: 'e', x: x + Math.cos(ang) * rx * R * 0.56, y: y + Math.sin(ang) * ry * R * 0.56, rx: rx * R * 0.42, ry: ry * R * 0.42 });
  }
  // reeds, rocks and lily pads around the bank
  const bank = Array.from({ length: style === 'lava' ? 9 : 12 }, (_, i) => {
    const ang = (i / (style === 'lava' ? 9 : 12)) * TAU + (rnd() - 0.5) * 0.35;
    const R = radius(ang) * 1.12;
    return { x: x + Math.cos(ang) * rx * R, y: y + Math.sin(ang) * ry * R, seed: Math.floor(rnd() * 1e6), reed: rnd() < 0.5 && style !== 'lava' && style !== 'ice', p: rnd() * 6, s: 0.8 + rnd() * 0.6 };
  });
  const pads = Array.from({ length: 5 }, () => {
    const ang = rnd() * TAU;
    const d = 0.3 + rnd() * 0.4;
    return { x: x + Math.cos(ang) * rx * d, y: y + Math.sin(ang) * ry * d * 0.9, f: rnd() < 0.4 };
  });
  const glints = Array.from({ length: 9 }, () => ({ a: rnd() * TAU, d: 0.15 + rnd() * 0.65, s: 0.6 + rnd(), p: rnd() * 6 }));
  const pad = 90;
  const base = lazy(x - rx * 1.4 - pad, y - ry * 1.4 - pad, rx * 2.8 + pad * 2, ry * 2.8 + pad * 2, (g) => {
    // trampled bank, wet mud, then the water in graded layers
    smooth(g, pts, 1.2, x, y); g.fillStyle = 'rgba(30,15,40,0.14)'; g.fill();
    smooth(g, pts, 1.17, x, y); g.fillStyle = pal.bank; g.fill();
    smooth(g, pts, 1.09, x, y); g.fillStyle = pal.wet; g.fill();
    smooth(g, pts, 1.04, x, y); g.fillStyle = pal.rim; g.fill();
    smooth(g, pts, 1, x, y);
    const gr = g.createRadialGradient(x - rx * 0.15, y - ry * 0.1, 0, x, y, Math.max(rx, ry) * 1.15);
    gr.addColorStop(0, pal.deep); gr.addColorStop(0.55, pal.mid); gr.addColorStop(1, pal.shallow);
    g.fillStyle = gr; g.fill();
    g.lineWidth = 3; g.strokeStyle = darken(pal.wet, 0.4); g.stroke();
    // bright shallows and a soft inner shadow under the near bank
    smooth(g, pts, 0.93, x, y); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.stroke();
    smooth(g, pts, 0.97, x, y); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.stroke();
    if (style === 'ice') {
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const a0 = rnd() * TAU; const d = 0.1 + rnd() * 0.6;
        const sx = x + Math.cos(a0) * rx * d; const sy = y + Math.sin(a0) * ry * d;
        g.beginPath(); g.moveTo(sx, sy);
        for (let k = 0; k < 3; k++) g.lineTo(sx + (rnd() - 0.3) * 80 * (k + 1) / 2, sy + (rnd() - 0.5) * 50 * (k + 1) / 2);
        g.stroke();
      }
    } else if (style !== 'lava') {
      for (const p of pads) {
        oval(g, p.x, p.y, 14, 8, '#3fa34d', 2);
        g.fillStyle = pal.mid; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 14, p.y - 4); g.lineTo(p.x + 13, p.y + 3); g.fill();
        if (p.f) { oval(g, p.x, p.y - 4, 6, 4.5, '#ffd0e4', 1.5); oval(g, p.x, p.y - 4, 2.4, 2, '#ffd23f'); }
      }
    }
    for (const b of bank) if (!b.reed) {
      shade(g, b.x, b.y + 8, 18 * b.s);
      drawRock(g, b.x, b.y, (style === 'lava' ? 12 : 11) * b.s, 9 * b.s, [style === 'lava' ? '#3a3140' : style === 'ice' ? '#aecbe0' : '#9aa3b5', style === 'lava' ? '#5d4f66' : style === 'ice' ? '#e3f2fa' : '#c3cad8'], b.seed, style === 'water' ? 'moss' : style === 'ice' ? 'snow' : 'plain');
    }
  });
  return {
    layer: 'ground', y, x, area, keep: Math.max(rx, ry) * 1.2 + 70, solids,
    light: style === 'lava' ? { r: rx + 190, color: '255,110,30', a: 0.42 } : style === 'ice' ? { r: rx + 120, color: '170,225,255', a: 0.14 } : undefined,
    draw: (g, t) => {
      base(g);
      g.save();
      smooth(g, pts, 0.98, x, y);
      g.clip();
      if (style === 'lava') {
        for (const b of glints) {
          const wob = Math.sin(t * 2 + b.p);
          const px = x + Math.cos(b.a) * rx * b.d;
          const py = y + Math.sin(b.a) * ry * b.d;
          oval(g, px, py, (12 + wob * 3) * b.s, (7 + wob * 2) * b.s, '#ffb02e');
          oval(g, px + 3, py - 1, 5 * b.s, 3 * b.s, '#fff2a8');
        }
        g.restore();
        return;
      }
      g.lineCap = 'round';
      g.strokeStyle = pal.glint;
      g.lineWidth = 2.4;
      for (const b of glints) {
        const px = x + Math.cos(b.a) * rx * b.d;
        const py = y + Math.sin(b.a) * ry * b.d;
        const w = (10 + Math.sin(t * 1.6 + b.p) * 4) * b.s;
        g.globalAlpha = style === 'ice' ? 0.25 : 0.5 + Math.sin(t * 1.6 + b.p) * 0.3;
        g.beginPath(); g.moveTo(px - w, py); g.quadraticCurveTo(px, py - 4, px + w, py); g.stroke();
      }
      // expanding ripples
      if (style !== 'ice') {
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.35 + i / 3) % 1;
          const gl = glints[i];
          g.globalAlpha = (1 - ph) * 0.5;
          g.lineWidth = 1.6;
          g.beginPath();
          g.ellipse(x + Math.cos(gl.a + i) * rx * 0.4, y + Math.sin(gl.a + i) * ry * 0.35, 6 + ph * 34, (6 + ph * 34) * 0.55, 0, 0, TAU);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
      g.restore();
      // swaying reeds
      for (const b of bank) {
        if (!b.reed) continue;
        for (let k = 0; k < 4; k++) {
          const bx = b.x + (k - 1.5) * 5;
          const sway = Math.sin(t * 1.5 + b.p + k) * 4;
          g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(bx, b.y + 4); g.quadraticCurveTo(bx + sway * 0.4, b.y - 18 * b.s, bx + sway, b.y - 34 * b.s); g.stroke();
          g.strokeStyle = k % 2 ? '#5fae4a' : '#79c85f'; g.lineWidth = 2.6; g.stroke();
          if (k === 1 || k === 2) { oval(g, bx + sway, b.y - 36 * b.s, 3, 7, '#8a5a3b', 1.5); }
        }
      }
    },
  };
}

// ------------------------------------------------------------------ ruins

/** Cracked, uneven flagstones with moss and grass pushing through the gaps. */
function floor(area: number, lx: number, ly: number, w: number, h: number, th: Theme, seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const cols = Math.round(w / 48);
  const rows = Math.round(h / 40);
  const cw = w / cols;
  const rh = h / rows;
  const pad = 30;
  const draw = lazy(x - w / 2 - pad, y - h / 2 - pad, w + pad * 2, h + pad * 2, (g) => {
    // dirt showing between the stones
    g.fillStyle = 'rgba(80,60,40,0.35)';
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const edge = i === 0 || j === 0 || i === cols - 1 || j === rows - 1;
      if (edge && rnd() < 0.3) continue;
      const jx = (rnd() - 0.5) * 6;
      const jy = (rnd() - 0.5) * 6;
      const px = x - w / 2 + i * cw + jx;
      const py = y - h / 2 + j * rh + jy;
      if (rnd() < 0.1) continue; // missing stone
      const c0 = [px + 2 + rnd() * 3, py + 2 + rnd() * 3];
      const c1 = [px + cw - 2 - rnd() * 3, py + 2 + rnd() * 3];
      const c2 = [px + cw - 2 - rnd() * 3, py + rh - 2 - rnd() * 3];
      const c3 = [px + 2 + rnd() * 3, py + rh - 2 - rnd() * 3];
      const shadeAmt = rnd();
      const col = shadeAmt < 0.3 ? th.floor : shadeAmt < 0.65 ? th.stone : th.top;
      poly(g, [c0[0], c0[1], c1[0], c1[1], c2[0], c2[1], c3[0], c3[1]], col, 2);
      // tiny crack
      if (rnd() < 0.35) {
        g.strokeStyle = 'rgba(30,15,40,0.35)'; g.lineWidth = 1.3; g.beginPath();
        const sx = px + cw * (0.2 + rnd() * 0.5); const sy = py + rh * 0.2;
        g.moveTo(sx, sy); g.lineTo(sx + (rnd() - 0.5) * 14, sy + rh * 0.35); g.lineTo(sx + (rnd() - 0.5) * 18, sy + rh * 0.65); g.stroke();
      }
      if (rnd() < 0.3) oval(g, px + cw * rnd(), py + rh * (0.2 + rnd() * 0.6), 6 + rnd() * 8, 3 + rnd() * 4, th.moss, 0);
    }
    // grass in the joints
    g.strokeStyle = '#5ea53a'; g.lineWidth = 1.8; g.lineCap = 'round';
    for (let k = 0; k < 40; k++) {
      const gx = x - w / 2 + rnd() * w; const gy = y - h / 2 + rnd() * h;
      g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx - 2, gy - 6 - rnd() * 4); g.moveTo(gx, gy); g.lineTo(gx + 3, gy - 5 - rnd() * 4); g.stroke();
    }
  });
  return { layer: 'ground', y, x, area, keep: Math.max(w, h) / 2 + 30, solids: [], draw: (g) => draw(g) };
}

/** Masonry wall: running-bond bricks, a ragged broken top, moss and a hanging vine. */
function wall(area: number, lx: number, ly: number, w: number, h: number, th: Theme, seed: number, height = 46): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const colW = 14;
  const n = Math.max(2, Math.round(w / colW));
  const tops: number[] = [];
  let cur = rnd() * 0.5;
  for (let i = 0; i < n; i++) { cur = Math.max(0, Math.min(0.75, cur + (rnd() - 0.5) * 0.45)); tops.push(cur); }
  const pad = 40;
  const draw = lazy(x - pad, y - height - pad, w + pad * 2, height + h + pad * 2 + 10, (g) => {
    const base = y + h;
    const top = (i: number) => base - height * (1 - tops[i] * 0.7);
    shade(g, x + w / 2, base + 5, w * 0.58);
    // silhouette with a ragged top
    const sil = () => {
      g.beginPath();
      g.moveTo(x, base);
      for (let i = 0; i < n; i++) { const tx = x + (i * w) / n; g.lineTo(tx, top(i)); g.lineTo(tx + w / n, top(i)); }
      g.lineTo(x + w, base);
      g.closePath();
    };
    sil();
    g.fillStyle = darken(th.stone, 0.45);
    g.fill();
    g.save();
    sil();
    g.clip();
    // bricks
    const rowH = 12;
    for (let r = 0, yy = base - rowH; yy > base - height - rowH; r++, yy -= rowH) {
      let bx = x - (r % 2 ? 14 : 0);
      while (bx < x + w) {
        const bw = 22 + rnd() * 14;
        const t = rnd();
        g.fillStyle = t < 0.3 ? th.floor : t < 0.7 ? th.stone : th.top;
        g.beginPath();
        g.roundRect(bx + 1, yy + 1, bw - 2, rowH - 2, 2.5);
        g.fill();
        if (rnd() < 0.25) { g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(bx + 2, yy + 2, bw - 4, 2); }
        bx += bw;
      }
    }
    // shading, moss, damp base
    const sh = g.createLinearGradient(x, 0, x + w, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(20,10,30,0.28)');
    g.fillStyle = sh; g.fillRect(x, base - height - 6, w, height + 6);
    const dg = g.createLinearGradient(0, base - 14, 0, base);
    dg.addColorStop(0, 'rgba(20,10,30,0)'); dg.addColorStop(1, 'rgba(20,10,30,0.3)');
    g.fillStyle = dg; g.fillRect(x, base - 14, w, 14);
    for (let k = 0; k < Math.max(2, w / 38); k++) oval(g, x + rnd() * w, top(Math.floor(rnd() * n)) + 4 + rnd() * 6, 10 + rnd() * 12, 4 + rnd() * 4, th.moss, 0);
    g.restore();
    sil();
    g.lineWidth = 3; g.strokeStyle = darken(th.stone, 0.75); g.stroke();
    // lighter cap along the top of every standing column
    g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = lighten(th.top, 0.25);
    for (let i = 0; i < n; i++) { const tx = x + (i * w) / n; g.beginPath(); g.moveTo(tx + 1, top(i) + 0.5); g.lineTo(tx + w / n - 1, top(i) + 0.5); g.stroke(); }
    // hanging vine
    if (w > 60) {
      const vx = x + w * (0.25 + rnd() * 0.5);
      g.strokeStyle = '#3f8f3c'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(vx, top(Math.floor(((vx - x) / w) * n)));
      g.bezierCurveTo(vx + 6, base - height * 0.5, vx - 8, base - height * 0.3, vx + 2, base - 4); g.stroke();
      for (let k = 0; k < 6; k++) oval(g, vx + Math.sin(k * 1.7) * 6, base - height * 0.85 + k * (height * 0.14), 4.5, 3, k % 2 ? '#56b04a' : '#3f8f3c', 0, 0.6);
    }
  });
  return { layer: 'tall', y: y + h, x, area, keep: 0, solids: [{ k: 'r', x, y, w, h }], draw: (g) => draw(g), tag: { k: 'wall', w, h, height, th, seed } };
}

/** A fluted column made of stacked drums; broken ones end in a jagged fracture. */
function pillar(area: number, lx: number, ly: number, r: number, H: number, th: Theme, broken = false, seed = 1): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const jag = Array.from({ length: 7 }, () => rnd());
  const pad = 30;
  const draw = lazy(x - r - pad, y - H - 30 - pad, (r + pad) * 2, H + 40 + pad * 2, (g) => {
    shade(g, x, y + 4, r * 1.9);
    // plinth
    g.beginPath(); g.roundRect(x - r * 1.3, y - 8, r * 2.6, 12, 4);
    g.fillStyle = th.top; g.fill(); g.lineWidth = 2.5; g.strokeStyle = darken(th.stone, 0.75); g.stroke();
    // shaft with lit left / shaded right
    const shaftTop = y - H;
    g.beginPath();
    if (broken) {
      g.moveTo(x - r, y - 6);
      g.lineTo(x - r, shaftTop + 8);
      for (let i = 0; i < jag.length; i++) g.lineTo(x - r + ((i + 1) / jag.length) * r * 2, shaftTop - jag[i] * 16 + (i % 2 ? 4 : 0));
      g.lineTo(x + r, y - 6);
    } else { g.rect(x - r, shaftTop, r * 2, H - 6); }
    g.closePath();
    const sg = g.createLinearGradient(x - r, 0, x + r, 0);
    sg.addColorStop(0, lighten(th.top, 0.2)); sg.addColorStop(0.35, th.stone); sg.addColorStop(1, darken(th.stone, 0.5));
    g.fillStyle = sg; g.fill(); g.lineWidth = 2.5; g.strokeStyle = darken(th.stone, 0.75); g.stroke();
    // drum seams + flutes
    g.strokeStyle = 'rgba(20,10,30,0.28)'; g.lineWidth = 1.6;
    for (let yy = y - 22; yy > shaftTop + 8; yy -= 24 + rnd() * 6) { g.beginPath(); g.moveTo(x - r, yy); g.quadraticCurveTo(x, yy + 4, x + r, yy); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    for (const f of [-0.45, 0.05]) { g.beginPath(); g.moveTo(x + r * f, y - 10); g.lineTo(x + r * f, shaftTop + 10); g.stroke(); }
    if (!broken) {
      g.beginPath(); g.roundRect(x - r * 1.25, shaftTop - 8, r * 2.5, 12, 4); g.fillStyle = th.top; g.fill(); g.lineWidth = 2.5; g.strokeStyle = darken(th.stone, 0.75); g.stroke();
    } else {
      oval(g, x, shaftTop - 4, r * 0.7, r * 0.22, 'rgba(255,255,255,0.15)', 0);
    }
    // moss at the foot and a creeper
    oval(g, x - r * 0.4, y - 8, r * 0.9, 5, th.moss, 0); oval(g, x + r * 0.5, y - 12, r * 0.6, 4, th.moss, 0);
    g.strokeStyle = '#3f8f3c'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + r * 0.6, y - 6); g.bezierCurveTo(x - r, y - H * 0.3, x + r, y - H * 0.5, x - r * 0.3, y - H * 0.7); g.stroke();
  });
  return { layer: 'tall', y, x, area, keep: r + 30, solids: [{ k: 'e', x, y, rx: r, ry: r * 0.55 }], draw: (g) => draw(g), tag: { k: 'pillar', r, H, th, broken, seed } };
}

/** Fallen masonry: tumbled blocks and stone chips. */
function rubble(area: number, lx: number, ly: number, th: Theme, seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const blocks = Array.from({ length: 3 }, () => ({ dx: (rnd() - 0.5) * 46, dy: (rnd() - 0.5) * 14, w: 16 + rnd() * 14, h: 10 + rnd() * 8, rot: (rnd() - 0.5) * 1.1, c: rnd() }));
  const chips = Array.from({ length: 6 }, () => ({ dx: (rnd() - 0.5) * 70, dy: (rnd() - 0.5) * 24, s: 2 + rnd() * 3 }));
  const draw = lazy(x - 60, y - 40, 120, 80, (g) => {
    for (const c of chips) oval(g, x + c.dx, y + c.dy, c.s, c.s * 0.7, th.floor, 1.5);
    for (const b of blocks) {
      g.save(); g.translate(x + b.dx, y + b.dy); g.rotate(b.rot);
      shade(g, 0, b.h * 0.5, b.w * 0.9);
      g.beginPath(); g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 3);
      const col = b.c < 0.4 ? th.stone : th.top;
      g.fillStyle = col; g.fill(); g.lineWidth = 2.2; g.strokeStyle = darken(th.stone, 0.75); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(-b.w / 2 + 2, -b.h / 2 + 2, b.w - 4, 3);
      g.fillStyle = th.moss; g.globalAlpha = 0.7; g.fillRect(-b.w / 2 + 1, b.h / 2 - 4, b.w * 0.5, 3); g.globalAlpha = 1;
      g.restore();
    }
  });
  return { layer: 'ground', y, x, area, keep: 0, solids: [], draw: (g) => draw(g) };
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

// ------------------------------------------------------------------ rocks, paths, plaza, springs

function boulders(area: number, lx: number, ly: number, colors: [string, string], seed: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const rnd = mulberry(seed);
  const style = area === 2 ? 'snow' : area === 3 ? 'lava' : area === 0 ? 'moss' : 'plain';
  const rocks = Array.from({ length: 4 }, (_, i) => ({ dx: (i - 1.5) * 38 + (rnd() - 0.5) * 14, dy: (rnd() - 0.5) * 24, r: 18 + rnd() * 16, seed: Math.floor(rnd() * 1e6) }));
  const draw = lazy(x - 130, y - 70, 260, 140, (g) => {
    for (const r of [...rocks].sort((p, q) => p.dy - q.dy)) {
      shade(g, x + r.dx, y + r.dy + r.r * 0.5, r.r * 1.4);
      drawRock(g, x + r.dx, y + r.dy - r.r * 0.25, r.r, r.r * 0.85, colors, r.seed, style);
    }
  });
  return {
    layer: 'tall', y: y + 14, x, area, keep: 100,
    solids: rocks.map((r) => ({ k: 'e', x: x + r.dx, y: y + r.dy, rx: r.r * 0.85, ry: r.r * 0.5 }) as Solid),
    draw: (g) => draw(g),
    tag: { k: 'boulders', rocks, colors, style },
  };
}

/** A worn track: soft edges, packed centre, scattered flagstones and tufts along the sides. */
function dirtPath(area: number, pts: [number, number][], dirt: string, stone: string, seed: number): Piece {
  const a = AREAS[area];
  const rnd = mulberry(seed);
  const P = pts.map(([px, py]) => [a.x + px, a.y + py] as [number, number]);
  const xs = P.map((p) => p[0]); const ys = P.map((p) => p[1]);
  const minX = Math.min(...xs) - 80; const minY = Math.min(...ys) - 80;
  const w = Math.max(...xs) - minX + 80; const h = Math.max(...ys) - minY + 80;
  const trace = (g: CanvasRenderingContext2D) => {
    g.beginPath(); g.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
    g.lineTo(P[P.length - 1][0], P[P.length - 1][1]);
  };
  const draw = lazy(minX, minY, w, h, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [lw, al, c] of [[92, 0.1, darken(dirt, 0.4)], [80, 0.16, darken(dirt, 0.3)], [68, 0.4, darken(dirt, 0.2)], [58, 1, dirt], [34, 0.5, lighten(dirt, 0.25)]] as const) {
      trace(g); g.lineWidth = lw; g.strokeStyle = c; g.globalAlpha = al; g.stroke();
    }
    g.globalAlpha = 1;
    // sample points along the path for details
    const samples: [number, number, number][] = [];
    for (let i = 0; i < P.length - 1; i++) {
      const [x0, y0] = P[i]; const [x1, y1] = P[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0); const ang = Math.atan2(y1 - y0, x1 - x0);
      for (let d = 0; d < len; d += 22) samples.push([x0 + Math.cos(ang) * d, y0 + Math.sin(ang) * d, ang]);
    }
    for (const [sx, sy, ang] of samples) {
      const nx = -Math.sin(ang); const ny = Math.cos(ang);
      // flagstones set in the surface
      if (rnd() < 0.55) {
        const off = (rnd() - 0.5) * 30;
        const px = sx + nx * off; const py = sy + ny * off; const s = 7 + rnd() * 7;
        poly(g, [px - s, py - s * 0.5, px - s * 0.3, py - s * 0.8, px + s * 0.9, py - s * 0.4, px + s, py + s * 0.4, px, py + s * 0.7, px - s * 0.9, py + s * 0.3], rnd() < 0.5 ? stone : lighten(stone, 0.12), 1.8);
      }
      // pebbles + wheel ruts
      if (rnd() < 0.5) oval(g, sx + nx * (rnd() - 0.5) * 50, sy + ny * (rnd() - 0.5) * 50, 2 + rnd() * 2, 1.5 + rnd(), darken(dirt, 0.35), 0);
      // grass and little flowers along the verge
      for (const side of [-1, 1]) {
        if (rnd() < 0.5) {
          const gx = sx + nx * side * (34 + rnd() * 8); const gy = sy + ny * side * (34 + rnd() * 8);
          g.strokeStyle = '#5ea53a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx - 2, gy - 7); g.moveTo(gx, gy); g.lineTo(gx + 2.5, gy - 6); g.stroke();
          if (rnd() < 0.12) oval(g, gx, gy - 8, 2.4, 2.4, rnd() < 0.5 ? '#fff' : '#ffd23f', 0);
        }
      }
    }
  });
  return { layer: 'ground', y: P[0][1], x: P[0][0], area, keep: 0, solids: [], draw: (g) => draw(g) };
}

/** Cobbled arrival plaza around the spawn point. */
function plaza(cx: number, cy: number): Piece {
  const rnd = mulberry(77);
  const draw = lazy(cx - 110, cy - 70, 220, 140, (g) => {
    const rim = blob(cx, cy + 10, 88, 48, 5, 0.06);
    smooth(g, rim.pts, 1.12, cx, cy + 10); g.fillStyle = 'rgba(30,15,40,0.15)'; g.fill();
    smooth(g, rim.pts, 1.04, cx, cy + 10); g.fillStyle = '#b9a47a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#6d5a3c'; g.stroke();
    // concentric rings of cobbles
    for (let ring = 3; ring >= 0; ring--) {
      const rr = 0.2 + ring * 0.24;
      const count = 6 + ring * 7;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + ring * 0.4;
        const px = cx + Math.cos(ang) * 84 * rr; const py = cy + 10 + Math.sin(ang) * 46 * rr;
        const s = 7 + ring * 1.2 + rnd() * 2;
        oval(g, px, py, s, s * 0.62, rnd() < 0.5 ? '#d9c9a3' : '#cdb98d', 1.6);
      }
    }
    oval(g, cx, cy + 10, 12, 7, '#efe2c0', 2);
  });
  return { layer: 'ground', y: cy, x: cx, area: 0, keep: 0, solids: [], draw: (g) => draw(g) };
}

/** Healing spring: a runed stone ring around glowing water. Standing inside slowly restores health. */
function spring(area: number, lx: number, ly: number, color: string, stone: string, rune: string): Piece[] {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  const R = 82;
  const base = lazy(x - R - 30, y - R - 20, (R + 30) * 2, (R + 30) * 1.4, (g) => {
    const ellipse = (rx: number, ry: number, fill: string, line = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = darken(stone, 0.75); g.stroke(); } };
    ellipse(R + 14, (R + 14) * 0.62, 'rgba(30,15,40,0.18)');
    ellipse(R + 6, (R + 6) * 0.6, stone, 3);
    ellipse(R - 6, (R - 6) * 0.58, lighten(stone, 0.18), 2.5);
    // stone blocks around the rim
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * TAU;
      const px = x + Math.cos(ang) * (R - 1); const py = y + Math.sin(ang) * (R - 1) * 0.6;
      poly(g, [px - 7, py - 3.5, px + 7, py - 3.5, px + 6, py + 4, px - 6, py + 4], i % 2 ? stone : lighten(stone, 0.1), 2);
    }
    ellipse(R - 22, (R - 22) * 0.58, darken(color, 0.55), 3);
    const gr = g.createRadialGradient(x, y, 4, x, y, R - 22);
    gr.addColorStop(0, lighten(color, 0.5)); gr.addColorStop(0.5, color); gr.addColorStop(1, darken(color, 0.35));
    g.save(); g.translate(0, 0); g.beginPath(); g.ellipse(x, y, R - 25, (R - 25) * 0.58, 0, 0, TAU); g.fillStyle = gr; g.fill(); g.restore();
  });
  const ground: Piece = {
    layer: 'ground', y, x, area, keep: R + 60, solids: [], heal: { r: R - 4 }, tag: { k: 'spring', R, rune },
    light: { r: 190, color: [1, 3, 5].map((i) => parseInt(rune.slice(i, i + 2), 16)).join(','), a: 0.34 },
    draw: (g, t) => {
      base(g);
      // glowing rune ring that slowly turns, and rising motes
      g.save();
      g.translate(x, y); g.scale(1, 0.6); g.rotate(t * 0.25);
      g.strokeStyle = rune; g.globalAlpha = 0.55 + Math.sin(t * 2) * 0.2; g.lineWidth = 2.4; g.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const ang = (i / 8) * TAU; g.beginPath(); g.arc(0, 0, R - 36, ang, ang + 0.42); g.stroke(); g.beginPath(); g.moveTo(Math.cos(ang + 0.6) * (R - 44), Math.sin(ang + 0.6) * (R - 44)); g.lineTo(Math.cos(ang + 0.6) * (R - 30), Math.sin(ang + 0.6) * (R - 30)); g.stroke(); }
      g.restore();
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const ph = (t * 0.35 + i / 9) % 1;
        const ang = i * 2.4;
        const px = x + Math.cos(ang) * (18 + (i % 3) * 20); const py = y - ph * 70 + Math.sin(ang) * 8;
        const gr = g.createRadialGradient(px, py, 0, px, py, 8);
        gr.addColorStop(0, `rgba(255,255,255,${(1 - ph) * 0.8})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(px - 8, py - 8, 16, 16);
      }
      g.globalCompositeOperation = 'source-over';
    },
  };
  const core: Piece = {
    layer: 'tall', y: y + 6, x, area, keep: 0, solids: [{ k: 'e', x, y, rx: 15, ry: 8 }], tag: { k: 'springcore', stone, rune, color },
    draw: (g, t) => {
      shade(g, x, y + 6, 26);
      poly(g, [x - 14, y + 4, x - 10, y - 26, x, y - 40, x + 10, y - 26, x + 14, y + 4], stone, 3);
      poly(g, [x, y - 40, x + 10, y - 26, x + 14, y + 4, x + 2, y + 4], darken(stone, 0.3), 2);
      // glowing heart rune
      g.save(); g.translate(x, y - 18); g.scale(1 + Math.sin(t * 3) * 0.06, 1 + Math.sin(t * 3) * 0.06);
      g.globalCompositeOperation = 'lighter';
      const gl = g.createRadialGradient(0, 0, 0, 0, 0, 26); gl.addColorStop(0, rune); gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.fillRect(-26, -26, 52, 52); g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-3.2, -2, 3.8, Math.PI, 0); g.arc(3.2, -2, 3.8, Math.PI, 0); g.lineTo(0, 7); g.closePath(); g.fill();
      g.restore();
    },
  };
  return [ground, core];
}

// ------------------------------------------------------------------ builders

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

// --- desert / snow / lava props

function palm(area: number, lx: number, ly: number, lean: number): Piece {
  const a = AREAS[area];
  const x = a.x + lx;
  const y = a.y + ly;
  return {
    layer: 'tall', y, x, area, keep: 40, tag: { k: 'palm', lean },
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
    layer: 'tall', y, x, area, keep: 190 * s, tag: { k: 'pyramid', s },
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
    layer: 'tall', y, x, area, keep: 110, tag: { k: 'igloo' },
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
    layer: 'tall', y, x, area, keep: 30, tag: { k: 'snowman' },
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
    layer: 'tall', y, x, area, keep: 60, tag: { k: 'crystal', h, color },
    solids: [{ k: 'e', x, y, rx: 20, ry: 10 }],
    light: { r: 120, color: '120,210,255', a: 0.32, dy: -h * 0.5 },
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
    layer: 'tall', y, x, area, keep: 60, tag: { k: 'spire', h },
    solids: [{ k: 'e', x, y, rx: 20, ry: 10 }],
    light: { r: 100, color: '255,120,40', a: 0.2, dy: -h * 0.4 },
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
    layer: 'ground', y, x, area, keep: 0, solids: [], tag: { k: 'vent' },
    light: { r: 110, color: '255,130,40', a: 0.36 },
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

const MEADOW: Theme = { moss: '#6aa84f', stone: '#aeb4c4', top: '#cfd5e3', floor: '#9aa3b5' };
const SNOWY: Theme = { moss: '#8fc9c0', stone: '#9ab6d2', top: '#dcecf8', floor: '#b9d6ea' };
const BURNT: Theme = { moss: '#6b4a3a', stone: '#4a3a52', top: '#6a566f', floor: '#3a2d42' };
const SAND: Theme = { moss: '#9bb35a', stone: '#d9b06a', top: '#efd08e', floor: '#c99f58' };

const L = (n: number) => Math.round(n * LS);

export const PIECES: Piece[] = [
  // ---- 0: Giggle Meadow
  lake(0, L(1000), L(1180), 200, 120, 'water', 11),
  ...ruins(0, L(300), L(520), MEADOW, 100),
  plaza(SPAWN.x, SPAWN.y),
  dirtPath(0, [[L(340), L(1250)], [L(360), L(1050)], [L(300), L(860)], [L(310), L(700)]], '#c9a877', '#b3b6c2', 5),
  ...spring(0, L(700), L(1400), '#5fd7ff', '#aeb4c4', '#7dffb0'),
  flowers(0, L(650), L(880), 110, ['#ff8fb8', '#fff', '#ffd23f', '#b48bff'], 21),
  flowers(0, L(200), L(1000), 90, ['#ff8fb8', '#ffffff'], 22),
  flowers(0, L(1250), L(420), 100, ['#ffd23f', '#7ec8ff', '#fff'], 23),
  flowers(0, L(600), L(200), 80, ['#b48bff', '#ff8fb8'], 24),
  flowers(0, L(780), L(1060), 60, ['#fff', '#ffd23f'], 25),
  boulders(0, L(1000), L(560), ['#9aa3b5', '#c3cad8'], 31),
  boulders(0, L(150), L(1400), ['#9aa3b5', '#c3cad8'], 32),
  mushrooms(0, L(1400), L(1450), 41),
  mushrooms(0, L(560), L(1380), 42),

  // ---- 1: Sizzle Sands
  lake(1, L(400), L(1150), 170, 100, 'oasis', 12),
  dirtPath(1, [[L(80), L(800)], [L(400), L(780)], [L(700), L(800)], [L(1000), L(760)]], '#e3be7a', '#c99f58', 6),
  ...spring(1, L(620), L(820), '#5fe8d8', '#d9b06a', '#9dfff0'),
  palm(1, L(250), L(1040), -1), palm(1, L(560), L(1060), 1), palm(1, L(290), L(1270), -0.6), palm(1, L(520), L(1280), 0.7),
  pyramid(1, L(1150), L(720), 1),
  pillar(1, L(1010), L(840), 17, 78, SAND, true, 200), pillar(1, L(1290), L(840), 17, 94, SAND, false, 201),
  rubble(1, L(1100), L(830), SAND, 202),
  bones(1, L(350), L(450)), bones(1, L(1250), L(1050)),
  dunes(1, L(900), L(980), 170, ['#e8bf68', '#f6d98f']),
  dunes(1, L(200), L(300), 140, ['#e8bf68', '#f6d98f']),
  dunes(1, L(1350), L(260), 150, ['#e8bf68', '#f6d98f']),
  boulders(1, L(1000), L(1400), ['#c98756', '#e6ab78'], 33),
  pillar(1, L(140), L(700), 16, 82, SAND, false, 203), pillar(1, L(240), L(700), 16, 58, SAND, true, 204),

  // ---- 2: Brrr Peaks
  lake(2, L(800), L(1000), 210, 120, 'ice', 13),
  dirtPath(2, [[L(800), L(1580)], [L(900), L(1400)], [L(1050), L(1250)], [L(1200), L(1050)], [L(1260), L(900)]], '#d5e4ef', '#9ab6d2', 7),
  ...spring(2, L(400), L(500), '#9fe8ff', '#9ab6d2', '#c6f4ff'),
  igloo(2, L(1250), L(880)), igloo(2, L(1400), L(990)),
  snowman(2, L(1150), L(980)), snowman(2, L(1490), L(1100)), snowman(2, L(560), L(1300)),
  crystal(2, L(600), L(420), 90, ['#7fd6ff', '#d4f3ff']), crystal(2, L(660), L(450), 60, ['#9be4ff', '#e8f9ff']),
  crystal(2, L(1000), L(560), 80, ['#7fd6ff', '#d4f3ff']), crystal(2, L(180), L(1250), 100, ['#a89bff', '#e0dcff']),
  dunes(2, L(300), L(300), 150, ['#f6fbff', '#ffffff']),
  dunes(2, L(1050), L(1300), 160, ['#f6fbff', '#ffffff']),
  boulders(2, L(400), L(1100), ['#8fb4d6', '#cbe3f7'], 34),
  ...ruins(2, L(880), L(280), SNOWY, 300),

  // ---- 3: Mount Ouchie
  lake(3, L(800), L(1150), 200, 110, 'lava', 14),
  dirtPath(3, [[L(1560), L(800)], [L(1450), L(790)], [L(1330), L(780)]], '#4a3a42', '#6a566f', 8),
  ...spring(3, L(380), L(900), '#ffb36b', '#4a3a52', '#ffd08a'),
  ...ruins(3, L(1150), L(760), BURNT, 400),
  spire(3, L(600), L(900), 110), spire(3, L(660), L(930), 70), spire(3, L(250), L(1200), 120), spire(3, L(1300), L(1250), 100), spire(3, L(900), L(300), 90),
  vent(3, L(500), L(1100)), vent(3, L(1300), L(500)), vent(3, L(200), L(800)),
  bones(3, L(1050), L(1400)),
  boulders(3, L(200), L(300), ['#3a3140', '#5d4f66'], 35),
];

export const SOLIDS: Solid[] = PIECES.flatMap((p) => p.solids);
export const HEAL_ZONES = PIECES.filter((p) => p.heal).map((p) => ({ x: p.x, y: p.y, r: p.heal!.r, area: p.area }));
export const KEEP_OUT = PIECES.filter((p) => p.keep > 0).map((p) => ({ x: p.x, y: p.y, r: p.keep, area: p.area }));
