/** Smooth vector cartoon art: everything is drawn with canvas paths, no sprites. */
import { AREAS, WEAPONS, type WeaponId } from './config';
import type { Enemy, Resource } from './engine';

type G = CanvasRenderingContext2D;
export const INK = '#2b1d2e';
const TAU = Math.PI * 2;

function paint(g: G, fill: string, line = 3) {
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
}

export function oval(g: G, x: number, y: number, rx: number, ry: number, fill: string, line = 3, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  paint(g, fill, line);
}

function box(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, line = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  paint(g, fill, line);
}

function poly(g: G, pts: number[], fill: string, line = 3) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  paint(g, fill, line);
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

export const shadow = (g: G, x: number, y: number, rx: number) => oval(g, x, y, rx, rx * 0.38, 'rgba(30,15,40,0.22)', 0);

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
  const skin = e.flash > 0 ? '#ffffff' : special ? '#d8b4fe' : a.warrior.skin;
  const cloth = special ? '#6d28d9' : a.warrior.cloth;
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
  const bob = Math.sin(time * 3) * 3 + Math.abs(Math.sin(e.walk)) * 4;
  const flip = Math.cos(e.facing) < 0 ? -1 : 1;
  const squash = e.windup > 0 ? 1 + Math.sin(time * 40) * 0.03 + 0.08 : 1;
  const skin = e.flash > 0 ? '#ffffff' : a.boss.skin;
  shadow(g, x, y + 30, 66);
  g.save();
  g.translate(x, y + 28);
  g.scale(flip * squash, 2 - squash);
  oval(g, -28, -2, 20, 11, INK, 0);
  oval(g, 28, -2, 20, 11, INK, 0);
  const t = -bob;
  // cape / wings behind the body
  if (e.area === 3) {
    const flap = Math.sin(time * 6) * 12;
    poly(g, [-35, t - 70, -100, t - 108 + flap, -82, t - 60 + flap, -96, t - 40 + flap, -40, t - 35], a.boss.cloth);
    poly(g, [35, t - 70, 100, t - 108 + flap, 82, t - 60 + flap, 96, t - 40 + flap, 40, t - 35], a.boss.cloth);
  } else poly(g, [-34, t - 66, -66, t - 6, 66, t - 6, 34, t - 66], a.boss.cloth);
  oval(g, 0, t - 46, 50, 46, skin);
  oval(g, 4, t - 30, 28, 24, e.area === 3 ? '#ffd9a0' : '#ffffff', 0);
  // arms
  const raise = e.windup > 0 ? -34 : 0;
  oval(g, -50, t - 38 + raise, 14, 18, skin);
  oval(g, 50, t - 38 + raise, 14, 18, skin);
  // head features
  if (e.area === 0) {
    // cow king: horns, spots, snout
    poly(g, [-30, t - 82, -52, t - 108, -14, t - 90], '#e8d8a8');
    poly(g, [30, t - 82, 52, t - 108, 14, t - 90], '#e8d8a8');
    oval(g, -28, t - 52, 11, 14, INK, 0);
    oval(g, 6, t - 48, 25, 15, '#ffb3c1');
    oval(g, -2, t - 48, 3.5, 5, INK, 0);
    oval(g, 16, t - 48, 3.5, 5, INK, 0);
  } else if (e.area === 1) {
    // pharaoh cat: ears, headdress stripes, whiskers
    poly(g, [-36, t - 76, -34, t - 112, -8, t - 88], skin);
    poly(g, [36, t - 76, 34, t - 112, 8, t - 88], skin);
    for (let i = 0; i < 4; i++) stroke(g, a.boss.cloth, 7, [-46 + i * 2, t - 64 + i * 13, -28 + i * 2, t - 58 + i * 13]);
    poly(g, [0, t - 52, 12, t - 52, 6, t - 45], '#ff6f91', 2);
    for (const d of [-1, 1]) {
      stroke(g, INK, 2, [6 + d * 10, t - 46, 6 + d * 36, t - 52]);
      stroke(g, INK, 2, [6 + d * 10, t - 42, 6 + d * 36, t - 38]);
    }
  } else if (e.area === 2) {
    // yeti with a pink bow
    for (let i = -4; i <= 4; i++) oval(g, i * 11, t - 87 + Math.abs(i) * 3, 8, 12, skin, 0);
    poly(g, [8, t - 92, -12, t - 108, -10, t - 80], a.boss.cloth);
    poly(g, [8, t - 92, 30, t - 108, 28, t - 80], a.boss.cloth);
    oval(g, 8, t - 93, 6, 6, '#ffd23f');
    oval(g, 6, t - 47, 22, 16, '#a9d4ee');
    box(g, -6, t - 44, 24, 8, 3, INK, 0);
    box(g, -2, t - 44, 5, 5, 1, '#fff', 0);
    box(g, 10, t - 44, 5, 5, 1, '#fff', 0);
  } else {
    // dragon
    poly(g, [-26, t - 82, -34, t - 116, -8, t - 90], a.boss.cloth);
    poly(g, [26, t - 82, 34, t - 116, 8, t - 90], a.boss.cloth);
    oval(g, 12, t - 48, 28, 17, skin);
    oval(g, 28, t - 54, 4, 3, INK, 0);
    stroke(g, INK, 3, [-8, t - 42, 32, t - 42]);
    for (let i = 0; i < 4; i++) poly(g, [-4 + i * 10, t - 42, 1 + i * 10, t - 34, 5 + i * 10, t - 42], '#fff', 1.5);
  }
  // eyes
  for (const d of [-1, 1]) {
    oval(g, 5 + d * 16, t - 68, 10, 10, '#fff', 2.5);
    oval(g, 7 + d * 16, t - 67, 4, 4, e.aggro ? '#d00000' : INK, 0);
    stroke(g, INK, 5, [5 + d * 28, t - 83, 5 + d * 7, t - 76]);
  }
  // crown
  poly(g, [-20, t - 90, -22, t - 114, -9, t - 101, 0, t - 119, 9, t - 101, 22, t - 114, 20, t - 90], '#ffd23f');
  oval(g, 0, t - 98, 4, 4, '#e63946', 2);
  g.restore();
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
      box(g, -9, -40, 18, 52, 6, a.tree === 'burnt' ? '#33232b' : '#a8703d');
      stroke(g, 'rgba(0,0,0,0.25)', 3, [-2, -26, -2, 0]);
      if (a.tree === 'pine') {
        for (let i = 0; i < 3; i++) {
          const yy = -28 - i * 25;
          const w = 42 - i * 9;
          poly(g, [-w + sway * i * 0.5, yy, sway * (i + 1) * 0.5, yy - 40, w + sway * i * 0.5, yy], a.leaf[i % 2]);
        }
        poly(g, [-11 + sway, -102, sway * 1.5, -118, 11 + sway, -102], '#fff', 0);
      } else {
        oval(g, -22 + sway, -50, 24, 22, a.leaf[0]);
        oval(g, 22 + sway, -52, 24, 22, a.leaf[0]);
        oval(g, sway, -72, 34, 30, a.leaf[0]);
        oval(g, -8 + sway, -78, 17, 14, a.leaf[1], 0);
        oval(g, 18 + sway, -54, 9, 7, a.leaf[1], 0);
        if (a.tree === 'oak') for (const [ax, ay] of [[-24, -48], [14, -82], [26, -56]]) oval(g, ax + sway, ay, 4.5, 4.5, '#ff4d4d', 2);
      }
    }
  } else {
    g.translate(wob, 0);
    shadow(g, 0, 14, 36);
    poly(g, [-34, 14, -28, -12, -10, -30, 14, -26, 32, -6, 34, 14, 12, 20, -16, 20], a.rock[0]);
    poly(g, [-26, -10, -10, -28, 12, -24, 4, -8, -12, -4], a.rock[1], 0);
    stroke(g, 'rgba(0,0,0,0.3)', 2.5, [6, -6, 14, 4, 12, 14]);
    if (a.tree === 'burnt') {
      stroke(g, '#ff8a3d', 3, [-22, 6, -10, 0, -6, 12]);
    }
  }
  // cracks appear as it takes damage
  const hurt = 1 - q.hp / q.maxHp;
  if (hurt > 0.34) stroke(g, INK, 2.5, [-6, -22, 2, -12, -4, -4, 5, 6]);
  if (hurt > 0.66) stroke(g, INK, 2.5, [10, -26, 4, -14, 12, -8]);
  g.restore();
}
