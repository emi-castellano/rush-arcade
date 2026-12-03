/** Smooth vector cartoon art: everything is drawn with canvas paths, no sprites. */
import { AREAS, WEAPONS, type WeaponId } from './config';
import type { Enemy, Resource } from './engine';
import { mulberry } from './world-rng';

type G = CanvasRenderingContext2D;
export const INK = '#2b1d2e';
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- shading
// Every shape is filled with a light → base → shade gradient and outlined in a darkened
// version of its own colour. Colour tones are cached, so this stays cheap per frame.

interface Tones { hi: string; lo: string; line: string }
const toneCache = new Map<string, Tones | null>();

const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const mix = (a: number[], b: number[], t: number) => `#${hex(a[0] + (b[0] - a[0]) * t)}${hex(a[1] + (b[1] - a[1]) * t)}${hex(a[2] + (b[2] - a[2]) * t)}`;
const SHADE = [58, 30, 78];
const INK_RGB = [43, 29, 46];

function parse(c: string): number[] | null {
  if (c[0] !== '#') return null;
  if (c.length === 4) return [parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16), parseInt(c[3] + c[3], 16)];
  if (c.length === 7) return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  return null;
}

export function tones(c: string): Tones | null {
  let t = toneCache.get(c);
  if (t !== undefined) return t;
  const rgb = parse(c);
  if (!rgb) t = null;
  else {
    const lum = (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) / 255;
    t = {
      hi: mix(rgb, [255, 250, 226], lum > 0.8 ? 0.4 : 0.38),
      lo: mix(rgb, SHADE, lum > 0.8 ? 0.46 : 0.52),
      line: mix(rgb, INK_RGB, 0.55),
    };
  }
  toneCache.set(c, t);
  return t;
}

export const darken = (c: string, t = 0.4) => {
  const rgb = parse(c);
  return rgb ? mix(rgb, SHADE, t) : c;
};
export const lighten = (c: string, t = 0.4) => {
  const rgb = parse(c);
  return rgb ? mix(rgb, [255, 250, 235], t) : c;
};

/** Fill + outline the current path. `b` = bounding box (x, y, w, h) used to place the light. */
function paint(g: G, fill: string, line = 3, b?: [number, number, number, number], round = false) {
  const t = b && tones(fill);
  if (t && b) {
    const [x, y, w, h] = b;
    let grad: CanvasGradient;
    if (round) {
      const r = Math.max(w, h) / 2;
      grad = g.createRadialGradient(x + w * 0.36, y + h * 0.3, r * 0.05, x + w / 2, y + h / 2, r * 1.08);
      grad.addColorStop(0, t.hi);
      grad.addColorStop(0.38, fill);
      grad.addColorStop(1, t.lo);
    } else {
      grad = g.createLinearGradient(x, y, x + w * 0.35, y + h);
      grad.addColorStop(0, t.hi);
      grad.addColorStop(0.45, fill);
      grad.addColorStop(1, t.lo);
    }
    g.fillStyle = grad;
  } else g.fillStyle = fill;
  g.fill();
  if (line) {
    // soft low-poly look: a thin tinted edge instead of a heavy ink outline
    g.lineWidth = Math.max(1, line * 0.45);
    g.globalAlpha = 0.7;
    g.strokeStyle = t ? t.line : INK;
    g.stroke();
    g.globalAlpha = 1;
  }
}

export function oval(g: G, x: number, y: number, rx: number, ry: number, fill: string, line = 3, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  paint(g, fill, line, [x - rx, y - ry, rx * 2, ry * 2], true);
  // glossy highlight on the bigger, saturated shapes
  if (rx > 9 && ry > 7 && line && fill !== INK && fill !== '#ffffff' && fill !== '#fff') {
    g.beginPath();
    g.ellipse(x - rx * 0.32, y - ry * 0.5, rx * 0.34, ry * 0.14, rot - 0.4, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fill();
  }
}

function box(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, line = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  paint(g, fill, line, [x, y, w, h]);
  if (w > 14 && h > 10 && line && fill !== INK) {
    g.beginPath();
    g.roundRect(x + 2.5, y + 2, w - 5, Math.min(4, h * 0.2), 3);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fill();
  }
}

export function poly(g: G, pts: number[], fill: string, line = 3) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  let x0 = pts[0], x1 = pts[0], y0 = pts[1], y1 = pts[1];
  for (let i = 2; i < pts.length; i += 2) {
    g.lineTo(pts[i], pts[i + 1]);
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  g.closePath();
  paint(g, fill, line, [x0, y0, x1 - x0, y1 - y0]);
}

function stroke(g: G, color: string, width: number, pts: number[]) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.stroke();
}

/** Soft contact shadow, pushed slightly away from the light (which sits up-left). */
export function shadow(g: G, x: number, y: number, rx: number) {
  g.save();
  // sun sits up-left, so every shadow is cast long to the lower right
  g.translate(x + rx * 0.4, y + rx * 0.06);
  g.rotate(0.12);
  g.scale(1.25, 0.46);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * 1.05);
  gr.addColorStop(0, 'rgba(12,28,20,0.6)');
  gr.addColorStop(0.65, 'rgba(12,28,20,0.4)');
  gr.addColorStop(1, 'rgba(12,28,20,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx * 1.05, 0, TAU);
  g.fill();
  g.restore();
}

/** Weapon drawn along +x, grip at the origin. */
export function drawWeapon(g: G, id: WeaponId, t = 0) {
  g.lineJoin = 'round';
  switch (id) {
    case 'chicken':
      stroke(g, INK, 8, [0, 0, 12, 0]);
      stroke(g, '#ff9f1c', 4, [0, 0, 12, 0]);
      oval(g, 24, 0, 14, 10, '#ffd23f');
      oval(g, 40, -5, 8, 8, '#ffd23f');
      poly(g, [46, -7, 55, -4, 46, -1], '#ff7b1c', 2);
      poly(g, [36, -12, 40, -18, 42, -12, 46, -15, 45, -9], '#e63946', 2);
      oval(g, 42, -7, 2, 2, INK, 0);
      break;
    case 'pan':
      box(g, -2, -4, 28, 8, 4, '#8a5a3b');
      oval(g, 40, 0, 17, 17, '#555b6b');
      oval(g, 40, 0, 11, 11, '#7b8293', 2);
      oval(g, 36, -5, 4, 3, '#c6ccda', 0);
      break;
    case 'baguette':
      oval(g, 32, 0, 38, 9, '#e0a458');
      for (let x = 12; x < 62; x += 14) stroke(g, '#a9692c', 3, [x, 4, x + 7, -5]);
      break;
    case 'banana':
      g.beginPath();
      g.moveTo(4, -2);
      g.quadraticCurveTo(26, 22, 50, -8);
      g.quadraticCurveTo(26, 6, 4, -2);
      paint(g, '#ffe135');
      oval(g, 50, -8, 3, 3, '#7a5a20', 0);
      break;
    case 'trout':
      poly(g, [4, 0, -8, -10, -8, 10], '#4f8fa8');
      oval(g, 34, 0, 33, 13, '#79c2d4');
      oval(g, 34, 5, 24, 6, '#d9f1f4', 0);
      poly(g, [26, -12, 40, -21, 44, -11], '#4f8fa8', 2);
      oval(g, 55, -3, 4, 4, '#fff', 2);
      oval(g, 56, -3, 1.6, 1.6, INK, 0);
      break;
    case 'plunger':
      box(g, -2, -4, 34, 8, 3, '#c58b52');
      box(g, 6, 2, 8, 10, 2, '#555b6b', 2);
      g.beginPath();
      g.arc(46, 0, 15, Math.PI * 0.5, Math.PI * 1.5);
      g.closePath();
      paint(g, '#e4574c');
      break;
    case 'hammer':
      box(g, -2, -4, 40, 8, 4, '#4cc9f0');
      box(g, 34, -20, 24, 40, 9, '#ff6fb5');
      box(g, 34, -24, 24, 9, 4, '#ffd23f');
      box(g, 34, 15, 24, 9, 4, '#ffd23f');
      break;
    case 'disco': {
      box(g, -4, -5, 16, 10, 3, '#8d93a5');
      const hue = (t * 240) % 360;
      g.save();
      g.shadowColor = `hsl(${hue} 100% 65%)`;
      g.shadowBlur = 14;
      box(g, 12, -4, 58, 8, 4, `hsl(${hue} 100% 70%)`, 0);
      g.restore();
      stroke(g, '#fff', 2.5, [16, 0, 66, 0]);
      break;
    }
    case 'taco':
      box(g, -2, -9, 34, 18, 6, '#5c6270');
      g.beginPath();
      g.arc(42, 0, 17, -Math.PI / 2, Math.PI / 2);
      g.closePath();
      paint(g, '#f4b942');
      oval(g, 44, -7, 5, 4, '#6fbf4a', 2);
      oval(g, 47, 1, 5, 4, '#e4574c', 2);
      oval(g, 44, 8, 5, 4, '#8a4b2d', 2);
      break;
  }
}

export function drawWeaponIcon(canvas: HTMLCanvasElement, id: WeaponId) {
  const size = 96;
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, size, size);
  g.save();
  g.translate(size / 2, size / 2);
  g.rotate(-Math.PI / 4);
  g.scale(1.15, 1.15);
  g.translate(id === 'banana' ? -27 : id === 'chicken' ? -27 : -31, 0);
  drawWeapon(g, id, 0.75);
  g.restore();
}

export interface HeroPose {
  facing: number;
  walk: number;
  moving: boolean;
  /** 0..1 progress of the current swing, or -1 when idle. */
  swing: number;
  weapon: WeaponId;
  flash: boolean;
  time: number;
}

/** The hero: a round potato-guy with googly eyes, a huge moustache, heart boxers and a propeller beanie. */
export function drawHero(g: G, x: number, y: number, p: HeroPose) {
  const bob = p.moving ? Math.abs(Math.sin(p.walk)) * 4 : Math.sin(p.time * 3) * 1.2;
  const lookX = Math.cos(p.facing);
  const lookY = Math.sin(p.facing);
  const flip = lookX < 0 ? -1 : 1;
  shadow(g, x, y + 14, 22);

  const weapon = () => {
    let a = p.facing;
    const w = WEAPONS[p.weapon];
    let reach = 18;
    if (p.swing >= 0) {
      const ease = 1 - Math.pow(1 - p.swing, 3);
      if (w.kind === 'melee') a += (w.arc >= TAU ? TAU : w.arc) * (ease - 0.5) * flip;
      else reach -= Math.sin(p.swing * Math.PI) * 10;
    } else a = flip > 0 ? -0.5 : Math.PI + 0.5;
    if (p.weapon === 'banana' && p.swing > 0.45) return;
    g.save();
    g.translate(x + Math.cos(a) * reach, y - 14 - bob + Math.sin(a) * reach * 0.8);
    g.rotate(a);
    if (Math.cos(a) < 0) g.scale(1, -1);
    drawWeapon(g, p.weapon, p.time);
    oval(g, 3, 0, 6.5, 6.5, '#ffcf9e');
    g.restore();
  };
  const behind = lookY < -0.35;
  if (behind) weapon();

  // skinny legs with oversized clown shoes
  const swing = p.moving ? Math.sin(p.walk) * 7 : 0;
  for (const side of [-1, 1]) {
    const fx = x + side * 8 + swing * side * 0.5;
    const fy = y + 12 - Math.max(0, swing * side) * 0.8;
    stroke(g, INK, 7, [x + side * 7, y - 4, fx, fy]);
    stroke(g, '#ffcf9e', 3, [x + side * 7, y - 4, fx, fy]);
    oval(g, fx + flip * 4, fy + 2, 11, 6, '#e63946');
  }

  const by = y - 20 - bob;
  // body
  oval(g, x, by, 19, 23, p.flash ? '#ff7b7b' : '#ffcf9e');
  // boxers with hearts
  g.save();
  g.beginPath();
  g.ellipse(x, by, 19, 23, 0, 0, TAU);
  g.clip();
  g.fillStyle = '#fff';
  g.fillRect(x - 22, by + 8, 44, 20);
  g.fillStyle = '#ff4d6d';
  for (const [hx, hy] of [[-10, 14], [3, 17], [13, 12]]) {
    g.beginPath();
    g.arc(x + hx - 2, by + hy, 2.4, 0, TAU);
    g.arc(x + hx + 2, by + hy, 2.4, 0, TAU);
    g.moveTo(x + hx - 4.2, by + hy + 1);
    g.lineTo(x + hx, by + hy + 6);
    g.lineTo(x + hx + 4.2, by + hy + 1);
    g.fill();
  }
  g.restore();
  stroke(g, INK, 2.5, [x - 17, by + 9, x + 17, by + 9]);

  const ex = lookX * 5;
  const ey = Math.max(-0.4, lookY) * 3;
  if (!behind) {
    // mismatched googly eyes
    oval(g, x - 7 + ex, by - 8 + ey, 8, 8.5, '#fff', 2.5);
    oval(g, x + 8 + ex, by - 9 + ey, 6.5, 7, '#fff', 2.5);
    const jig = p.moving ? Math.sin(p.walk * 2) * 1.2 : 0;
    oval(g, x - 7 + ex + lookX * 3, by - 8 + ey + lookY * 3 + jig, 3.2, 3.2, INK, 0);
    oval(g, x + 8 + ex + lookX * 2.5, by - 9 + ey + lookY * 2.5 - jig, 2.4, 2.4, INK, 0);
    // nose and enormous moustache
    const mx = x + ex * 1.2;
    const my = by + 3 + ey;
    g.beginPath();
    g.moveTo(mx, my - 2);
    g.bezierCurveTo(mx + 8, my - 5, mx + 12, my + 7, mx + 21, my - 3);
    g.bezierCurveTo(mx + 19, my + 12, mx + 5, my + 11, mx, my + 4);
    g.bezierCurveTo(mx - 5, my + 11, mx - 19, my + 12, mx - 21, my - 3);
    g.bezierCurveTo(mx - 12, my + 7, mx - 8, my - 5, mx, my - 2);
    paint(g, '#6b3a1f', 2);
    oval(g, mx, my - 3, 5.5, 4.5, '#ff9e80', 2);
  }
  // propeller beanie
  const hy = by - 20;
  g.beginPath();
  g.arc(x, hy + 3, 13, Math.PI, TAU);
  g.closePath();
  paint(g, '#3a86ff');
  g.beginPath();
  g.arc(x, hy + 3, 13, Math.PI * 1.35, Math.PI * 1.65);
  g.lineTo(x, hy + 3);
  paint(g, '#ffd23f', 0);
  stroke(g, INK, 3, [x, hy - 9, x, hy - 16]);
  const spin = Math.cos(p.time * (p.moving ? 22 : 7));
  oval(g, x - 8 * spin, hy - 17, Math.max(1.5, 9 * Math.abs(spin)), 3.5, '#ff4d6d', 2);
  oval(g, x + 8 * spin, hy - 17, Math.max(1.5, 9 * Math.abs(spin)), 3.5, '#35d07f', 2);

  if (!behind) weapon();
}

export function drawWarrior(g: G, e: Enemy, time: number) {
  const a = AREAS[e.area];
  const { x, y } = e;
  const special = e.role === 'special';
  const s = special ? 1.35 : 1;
  const bob = Math.abs(Math.sin(e.walk)) * 3;
  const flip = Math.cos(e.facing) < 0 ? -1 : 1;
  shadow(g, x, y + 12, 20 * s);
  if (e.treasure) {
    g.save();
    g.globalAlpha = 0.55 + Math.sin(time * 8) * 0.25;
    g.beginPath();
    g.ellipse(x, y + 12, 30, 12, 0, 0, TAU);
    g.lineWidth = 4;
    g.strokeStyle = '#fff2a8';
    g.stroke();
    g.restore();
  }
  if (special) {
    g.save();
    g.globalAlpha = 0.5 + Math.sin(time * 4) * 0.2;
    g.beginPath();
    g.ellipse(x, y + 12, 34, 14, 0, 0, TAU);
    g.lineWidth = 4;
    g.strokeStyle = '#ffd23f';
    g.stroke();
    g.restore();
  }
  g.save();
  g.translate(x, y);
  g.scale(s * flip, s);
  const gold = !!e.treasure;
  const skin = e.flash > 0 ? '#ffffff' : gold ? '#ffe27a' : special ? '#d8b4fe' : a.warrior.skin;
  const cloth = gold ? '#e08a1e' : special ? '#6d28d9' : a.warrior.cloth;
  const swing = Math.sin(e.walk) * 5;
  oval(g, -8 + swing, 9, 8, 5, INK, 0);
  oval(g, 8 - swing, 9, 8, 5, INK, 0);
  box(g, -13, -16 - bob, 26, 26, 10, cloth);
  oval(g, 0, -25 - bob, 17, 15, skin);
  // ears
  poly(g, [-15, -28 - bob, -27, -35 - bob, -14, -19 - bob], skin, 2.5);
  poly(g, [15, -28 - bob, 27, -35 - bob, 14, -19 - bob], skin, 2.5);
  // angry eyes + brows
  oval(g, -4, -27 - bob, 4.5, 4.5, '#fff', 2);
  oval(g, 8, -27 - bob, 4.5, 4.5, '#fff', 2);
  oval(g, -3, -26.5 - bob, 2, 2, INK, 0);
  oval(g, 9, -26.5 - bob, 2, 2, INK, 0);
  stroke(g, INK, 3, [-10, -35 - bob, 0, -31 - bob]);
  stroke(g, INK, 3, [14, -35 - bob, 5, -31 - bob]);
  // grin with one tooth
  box(g, -4, -20 - bob, 14, 5, 2, INK, 0);
  box(g, 0, -20 - bob, 4, 3.5, 0.5, '#fff', 0);
  if (special) {
    poly(g, [-14, -37 - bob, 0, -63 - bob, 14, -37 - bob], '#4c1d95');
    oval(g, 0, -38 - bob, 18, 5, '#6d28d9');
    oval(g, 1, -49 - bob, 3.5, 3.5, '#ffd23f', 0);
  } else {
    g.beginPath();
    g.arc(0, -32 - bob, 14, Math.PI, TAU);
    g.closePath();
    paint(g, '#8d93a5');
    poly(g, [-3, -45 - bob, 0, -55 - bob, 3, -45 - bob], '#e8e8ee', 2);
  }
  if (gold) {
    // sack of loot on its back
    oval(g, -16, -14 - bob, 13, 14, '#a8703d');
    poly(g, [-22, -26 - bob, -16, -32 - bob, -10, -26 - bob], '#a8703d', 2);
    oval(g, -16, -14 - bob, 6, 6, '#ffd23f', 1.5);
  }
  // weapon arm
  const wind = e.windup > 0 ? -1.4 : e.cooldown > 0.9 ? 0.8 : -0.3;
  g.translate(15, -8 - bob);
  g.rotate(wind);
  if (e.ranged) {
    oval(g, 14, 0, 8, 8, a.rock[0]);
  } else {
    box(g, 0, -3, 18, 6, 2, '#8a5a3b', 2);
    oval(g, 22, 0, 11, 8, special ? '#ffd23f' : '#a0714a', 2.5);
  }
  oval(g, 2, 0, 5, 5, skin, 2);
  g.restore();
}

export function drawBoss(g: G, e: Enemy, time: number) {
  const a = AREAS[e.area];
  const { x, y } = e;
  const bob = Math.sin(time * 3) * 2.5 + Math.abs(Math.sin(e.walk)) * 4;
  const flip = Math.cos(e.facing) < 0 ? -1 : 1;
  const squash = e.windup > 0 ? 1 + Math.sin(time * 40) * 0.03 + 0.08 : 1;
  const hit = e.flash > 0;
  const skin = hit ? '#ffffff' : a.boss.skin;
  const cloth = hit ? '#ffffff' : a.boss.cloth;
  const dark = hit ? '#ffffff' : '#3a2b45';
  shadow(g, x, y + 30, 70);
  g.save();
  g.translate(x, y + 28);
  g.scale(flip * squash, 2 - squash);
  const t = -bob;

  // dragon wings / yeti-and-cat tails go behind the body
  if (e.area === 3) {
    const flap = Math.sin(time * 6) * 12;
    for (const d of [-1, 1]) {
      poly(g, [d * 30, t - 66, d * 104, t - 112 + flap, d * 88, t - 74 + flap, d * 100, t - 52 + flap, d * 80, t - 40 + flap, d * 36, t - 30], cloth);
      stroke(g, INK, 2.5, [d * 34, t - 62, d * 98, t - 108 + flap]);
      stroke(g, INK, 2.5, [d * 36, t - 52, d * 90, t - 50 + flap]);
    }
  } else if (e.area === 1) {
    stroke(g, INK, 14, [30, t - 20, 62, t - 26, 70, t - 54]);
    stroke(g, skin, 8, [30, t - 20, 62, t - 26, 70, t - 54]);
  }

  // legs + feet
  for (const d of [-1, 1]) {
    box(g, d * 24 - 12, t - 20, 24, 20, 8, dark);
    oval(g, d * 26, t, 20, 9, cloth);
  }
  // torso
  box(g, -44, t - 78, 88, 66, 28, cloth);
  oval(g, 0, t - 38, 26, 22, e.area === 3 ? '#ffd9a0' : hit ? '#fff' : '#ffffff', 0);
  box(g, -44, t - 34, 88, 11, 4, dark);
  box(g, -9, t - 36, 18, 15, 3, '#ffd23f', 2.5);
  // arms: shoulder pads + fists
  const raise = e.windup > 0 ? -40 : Math.sin(e.walk) * 3;
  for (const d of [-1, 1]) {
    stroke(g, INK, 24, [d * 44, t - 68, d * 58, t - 40 + raise]);
    stroke(g, skin, 18, [d * 44, t - 68, d * 58, t - 40 + raise]);
    oval(g, d * 59, t - 36 + raise, 16, 15, skin);
    oval(g, d * 46, t - 70, 20, 15, e.area === 3 ? '#ffb020' : '#ffd23f');
    for (let k = -1; k <= 1; k++) oval(g, d * 60 + k * 6, t - 42 + raise, 2.6, 2.6, hit ? '#ddd' : 'rgba(0,0,0,0.22)', 0);
  }

  // head
  const hy = t - 98;
  if (e.area === 0) {
    // cow king: curved horns, floppy ears, big pink snout
    for (const d of [-1, 1]) {
      poly(g, [d * 26, hy - 20, d * 56, hy - 44, d * 46, hy - 18], '#f0e2b0');
      poly(g, [d * 36, hy + 2, d * 66, hy + 14, d * 42, hy + 22], skin);
    }
    oval(g, 0, hy, 42, 36, skin);
    oval(g, -22, hy - 8, 11, 13, INK, 0);
    oval(g, 20, hy - 14, 8, 8, INK, 0);
    oval(g, 0, hy + 14, 26, 17, '#ffb3c1');
    oval(g, -9, hy + 14, 3.5, 5, INK, 0);
    oval(g, 9, hy + 14, 3.5, 5, INK, 0);
  } else if (e.area === 1) {
    // pharaoh cat: pointed ears, striped headdress, whiskers
    for (const d of [-1, 1]) poly(g, [d * 22, hy - 24, d * 40, hy - 62, d * 46, hy - 14], skin);
    poly(g, [-44, hy - 14, 44, hy - 14, 54, hy + 52, -54, hy + 52, -44, hy + 20], cloth);
    for (let k = 0; k < 4; k++) stroke(g, '#ffd23f', 4, [-46 + k * 2, hy + k * 11, -30 + k * 2, hy + k * 11 + 4]), stroke(g, '#ffd23f', 4, [46 - k * 2, hy + k * 11, 30 - k * 2, hy + k * 11 + 4]);
    oval(g, 0, hy, 34, 33, skin);
    poly(g, [-5, hy + 8, 5, hy + 8, 0, hy + 15], '#ff6f91', 2);
    for (const d of [-1, 1]) {
      stroke(g, INK, 2, [d * 8, hy + 14, d * 36, hy + 8]);
      stroke(g, INK, 2, [d * 8, hy + 18, d * 36, hy + 22]);
    }
  } else if (e.area === 2) {
    // yeti: shaggy fur ring, blue face, fangs, pink bow
    for (let k = 0; k < 11; k++) {
      const ang = Math.PI + (k / 10) * Math.PI;
      poly(g, [Math.cos(ang - 0.18) * 38, hy + Math.sin(ang - 0.18) * 34, Math.cos(ang) * 58, hy + Math.sin(ang) * 54, Math.cos(ang + 0.18) * 38, hy + Math.sin(ang + 0.18) * 34], skin, 2.5);
    }
    for (const d of [-1, 1]) oval(g, d * 44, hy + 10, 12, 18, skin);
    oval(g, 0, hy, 40, 35, skin);
    oval(g, 0, hy + 8, 28, 22, '#a9d4ee');
    box(g, -13, hy + 12, 26, 11, 4, INK, 0);
    for (const d of [-1, 1]) poly(g, [d * 8, hy + 12, d * 4, hy + 22, d * 12, hy + 12], '#fff', 1.5);
    poly(g, [18, hy - 40, 2, hy - 56, 2, hy - 28], '#e0567a');
    poly(g, [18, hy - 40, 36, hy - 56, 36, hy - 28], '#e0567a');
    oval(g, 18, hy - 41, 6, 6, '#ffd23f');
  } else {
    // dragon: horns, long snout, fangs, spiky brow
    for (const d of [-1, 1]) {
      poly(g, [d * 22, hy - 26, d * 40, hy - 70, d * 10, hy - 34], '#ffd23f');
      poly(g, [d * 36, hy - 4, d * 62, hy - 12, d * 40, hy + 14], cloth);
    }
    oval(g, 0, hy, 40, 34, skin);
    oval(g, 6, hy + 14, 32, 19, skin);
    for (const d of [-1, 1]) oval(g, 6 + d * 12, hy + 8, 3, 3.5, INK, 0);
    stroke(g, INK, 3, [-14, hy + 22, 28, hy + 22]);
    for (let k = 0; k < 4; k++) poly(g, [-10 + k * 10, hy + 22, -5 + k * 10, hy + 31, k * 10, hy + 22], '#fff', 1.5);
  }
  // angry eyes + brows
  for (const d of [-1, 1]) {
    oval(g, d * 17, hy - 6, 10, 10.5, '#fff', 2.5);
    oval(g, d * 17 + 2, hy - 5, 4.2, 4.2, e.aggro ? '#d00000' : INK, 0);
    stroke(g, INK, 5, [d * 30, hy - 22, d * 8, hy - 14]);
  }
  // crown
  poly(g, [-20, hy - 32, -22, hy - 54, -9, hy - 43, 0, hy - 60, 9, hy - 43, 22, hy - 54, 20, hy - 32], '#ffd23f');
  oval(g, 0, hy - 40, 4, 4, '#e63946', 2);
  g.restore();
}


/**
 * A faceted, believable boulder: irregular silhouette, lit and shaded planes, cracks, speckles,
 * pebbles at its base, plus moss / snow caps / lava veins depending on the land.
 */
export function drawRock(g: G, x: number, y: number, rw: number, rh: number, colors: [string, string], seed: number, style: 'plain' | 'moss' | 'snow' | 'lava' = 'plain') {
  const rnd = mulberry(Math.floor(seed) | 0);
  const n = 11;
  const P: [number, number][] = [];
  const flat: number[] = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU - Math.PI / 2 + (rnd() - 0.5) * 0.25;
    const r = 0.8 + rnd() * 0.32;
    const px = x + Math.cos(ang) * rw * r;
    const py = Math.sin(ang) > 0 ? y + Math.sin(ang) * rh * 0.5 * r : y + Math.sin(ang) * rh * r;
    P.push([px, py]);
    flat.push(px, py);
  }
  const cx = x - rw * 0.06;
  const cy = y - rh * 0.1;
  // pebbles at the base
  oval(g, x - rw * 1.02, y + rh * 0.42, rw * 0.2, rh * 0.14, colors[0], 1.5);
  oval(g, x + rw * 0.95, y + rh * 0.46, rw * 0.14, rh * 0.1, colors[0], 1.5);
  poly(g, flat, colors[0]);
  const face = (idx: number[], color: string, alpha: number) => {
    g.beginPath();
    g.moveTo(cx, cy);
    for (const i of idx) g.lineTo(P[i][0], P[i][1]);
    g.closePath();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 1;
  };
  face([8, 9, 10, 0, 1], colors[1], 0.6); // lit plane
  face([2, 3, 4, 5, 6], darken(colors[0], 0.5), 0.5); // shaded plane
  face([6, 7, 8], darken(colors[0], 0.3), 0.3);
  // crisp light edge on the upper left
  g.beginPath();
  g.moveTo(P[8][0], P[8][1]);
  for (const i of [9, 10, 0, 1]) g.lineTo(P[i][0], P[i][1]);
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.stroke();
  // cracks + speckles
  g.strokeStyle = 'rgba(30,15,40,0.32)';
  g.lineWidth = 1.5;
  for (let k = 0; k < 2; k++) {
    const t = P[Math.floor(rnd() * n)];
    const mx = (cx + t[0]) / 2 + (rnd() - 0.5) * 8;
    const my = (cy + t[1]) / 2 + (rnd() - 0.5) * 8;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(mx, my);
    g.lineTo(t[0] * 0.85 + x * 0.15, t[1] * 0.85 + y * 0.15);
    g.stroke();
  }
  g.fillStyle = 'rgba(30,15,40,0.22)';
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.arc(x + (rnd() - 0.5) * rw * 1.2, y + (rnd() - 0.4) * rh * 0.8, 0.8 + rnd() * 1.4, 0, TAU);
    g.fill();
  }
  if (style === 'moss') {
    for (const [i, s] of [[10, 1], [0, 1.3], [1, 0.9]] as const) oval(g, P[i][0], P[i][1] + 3, rw * 0.3 * s, rh * 0.15 * s, '#5fae4a', 0);
    oval(g, x + rw * 0.6, y + rh * 0.35, rw * 0.22, rh * 0.1, '#6fc257', 0);
  } else if (style === 'snow') {
    const s = [P[8][0] + rw * 0.05, P[8][1] + rh * 0.08, P[9][0], P[9][1], P[10][0], P[10][1], P[0][0], P[0][1] - 1, P[1][0], P[1][1], P[2][0] - rw * 0.05, P[2][1] + rh * 0.1,
      x + rw * 0.45, y - rh * 0.05, x + rw * 0.2, y + rh * 0.14, x - rw * 0.1, y - rh * 0.02, x - rw * 0.35, y + rh * 0.1, P[8][0] + rw * 0.1, P[8][1] + rh * 0.3];
    poly(g, s, '#f6fcff', 2);
  } else if (style === 'lava') {
    g.strokeStyle = '#ff8a3d';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(x - rw * 0.5, y + rh * 0.25);
    g.lineTo(x - rw * 0.15, y);
    g.lineTo(x - rw * 0.25, y - rh * 0.35);
    g.moveTo(x + rw * 0.1, y + rh * 0.3);
    g.lineTo(x + rw * 0.35, y + rh * 0.05);
    g.stroke();
    g.strokeStyle = '#ffd27a';
    g.lineWidth = 1;
    g.stroke();
  }
}

/** Low-poly blob: a jittered polygon split into flat-shaded facets lit from the upper left. */
function facetBlob(g: G, x: number, y: number, rx: number, ry: number, color: string, seed: number, n = 9) {
  const rnd = mulberry(seed);
  const v: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + 0.3;
    const j = 0.86 + rnd() * 0.24;
    v.push([x + Math.cos(ang) * rx * j, y + Math.sin(ang) * ry * j]);
  }
  const cx = x - rx * 0.18;
  const cy = y - ry * 0.28;
  const hi = lighten(color, 0.42);
  const lo = darken(color, 0.55);
  const mid = [color, hi, lo];
  for (let i = 0; i < n; i++) {
    const p = v[i];
    const q = v[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2 - x;
    const my = (p[1] + q[1]) / 2 - y;
    const lit = (-mx * 0.7 - my * 0.9) / Math.hypot(mx, my); // facing the sun
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(p[0], p[1]);
    g.lineTo(q[0], q[1]);
    g.closePath();
    g.fillStyle = lit > 0.55 ? mid[1] : lit > -0.25 ? mid[0] : lit > -0.7 ? darken(color, 0.28) : mid[2];
    g.fill();
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 0.8;
    g.stroke();
  }
}

export function drawResource(g: G, q: Resource, time: number) {
  const a = AREAS[q.area];
  const wob = q.shake > 0 ? Math.sin(q.shake * 70) * q.shake * 16 : 0;
  const pop = q.grow < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - q.grow, 3)) : 1;
  g.save();
  g.translate(q.x, q.y);
  g.scale(pop, pop);
  if (q.type === 'tree') {
    shadow(g, 0, 10, 38);
    const sway = Math.sin(time * 1.3 + q.x) * 1.5 + wob;
    if (a.tree === 'cactus') {
      box(g, -34 + sway, -62, 14, 34, 7, a.leaf[0]);
      box(g, -34 + sway, -40, 28, 14, 7, a.leaf[0]);
      box(g, 20 + sway, -78, 14, 38, 7, a.leaf[0]);
      box(g, 6 + sway, -52, 28, 14, 7, a.leaf[0]);
      box(g, -13 + sway * 0.5, -94, 26, 106, 13, a.leaf[0]);
      stroke(g, a.leaf[1], 4, [-4 + sway * 0.5, -82, -4, -4]);
      oval(g, 3 + sway, -94, 7, 6, '#ff6f91', 2);
    } else {
      const burnt = a.tree === 'burnt';
      // trunk: lit left face, shaded right face
      const trunk = burnt ? '#33232b' : '#a8703d';
      poly(g, [-9, 12, -7, -38, 0, -40, 0, 12], lighten(trunk, 0.15), 0);
      poly(g, [0, 12, 0, -40, 8, -38, 10, 12], darken(trunk, 0.4), 0);
      if (a.tree === 'pine') {
        for (let i = 0; i < 3; i++) {
          const yy = -26 - i * 24;
          const w = 44 - i * 9;
          const tip = yy - 44;
          const sx = sway * (i + 1) * 0.5;
          const col = a.leaf[i % 2];
          poly(g, [-w + sway * i * 0.5, yy, sx, tip, sx + 2, yy + 8, 0, yy + 14], lighten(col, 0.3), 0);
          poly(g, [sx, tip, w + sway * i * 0.5, yy, 0, yy + 14, sx + 2, yy + 8], darken(col, 0.5), 0);
          poly(g, [-w + sway * i * 0.5, yy, 0, yy + 14, w + sway * i * 0.5, yy, w * 0.6, yy + 6, -w * 0.6, yy + 6], darken(col, 0.62), 0);
          poly(g, [-w * 0.45 + sway * i * 0.5, yy - 14, sx, tip, sx + w * 0.3, yy - 18], 'rgba(255,255,255,0.8)', 0);
        }
      } else {
        const L = a.leaf[0];
        facetBlob(g, -22 + sway, -48, 25, 22, darken(L, 0.15), Math.floor(q.x), 8);
        facetBlob(g, 24 + sway, -50, 25, 22, darken(L, 0.1), Math.floor(q.y), 8);
        facetBlob(g, sway, -72, 35, 31, L, Math.floor(q.x + q.y), 11);
        if (a.tree === 'oak') for (const [ax, ay] of [[-24, -46], [14, -82], [26, -54]]) oval(g, ax + sway, ay, 4, 4, '#ff4d4d', 1.5);
      }
    }
  } else {
    g.translate(wob, 0);
    shadow(g, 0, 14, 38);
    drawRock(g, 0, -4, 30, 26, a.rock as [string, string], q.x * 7 + q.y * 13, a.tree === 'pine' ? 'snow' : a.tree === 'burnt' ? 'lava' : a.tree === 'oak' ? 'moss' : 'plain');
  }
  // cracks appear as it takes damage
  const hurt = 1 - q.hp / q.maxHp;
  if (hurt > 0.34) stroke(g, INK, 2.5, [-6, -22, 2, -12, -4, -4, 5, 6]);
  if (hurt > 0.66) stroke(g, INK, 2.5, [10, -26, 4, -14, 12, -8]);
  g.restore();
}
