import { AREA, AREAS, REWARD_COLOR, RESPAWN, SPAWN, WORLD, type Reward, type RewardKind } from './config';
import { INK, drawBoss, drawHero, drawResource, drawWarrior, drawWeapon, oval, shadow } from './art';
import { fmtReward, type BonkEngine, type Enemy } from './engine';
import { Atmosphere, makeGroundTiles, makeWashes, type Light } from './atmosphere';
import { PIECES } from './landmarks';
import { GATES, WALLS, areaAt, makeDecorations, type Rect } from './world';

type G = CanvasRenderingContext2D;
export const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
const TAU = Math.PI * 2;

function rewardIcon(g: G, kind: RewardKind, x: number, y: number) {
  g.fillStyle = '#fff';
  g.beginPath();
  if (kind === 'maxHp') {
    g.arc(x - 3, y - 2, 3.6, Math.PI, 0);
    g.arc(x + 3, y - 2, 3.6, Math.PI, 0);
    g.lineTo(x, y + 7);
    g.closePath();
  } else if (kind === 'damage') {
    // sword
    g.moveTo(x + 7, y - 7);
    g.lineTo(x + 6, y - 2);
    g.lineTo(x - 1, y + 4);
    g.lineTo(x - 4, y + 1);
    g.lineTo(x + 2, y - 6);
    g.closePath();
    g.rect(x - 7, y + 3, 5, 4);
  } else {
    g.rect(x - 2.4, y - 7, 4.8, 14);
    g.rect(x - 7, y - 2.4, 14, 4.8);
  }
  g.fill();
}

/** Floating tag showing exactly what you get for breaking / beating something. */
function badge(g: G, x: number, y: number, reward: Reward) {
  const text = fmtReward(reward);
  g.font = `800 14px ${FONT}`;
  const w = g.measureText(text).width + 30;
  g.beginPath();
  g.roundRect(x - w / 2, y - 11, w, 22, 11);
  g.fillStyle = REWARD_COLOR[reward.kind];
  g.fill();
  g.lineWidth = reward.rare ? 3 : 2.5;
  g.strokeStyle = reward.rare ? '#ffe45e' : INK;
  g.stroke();
  rewardIcon(g, reward.kind, x - w / 2 + 12, y);
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, x - w / 2 + 22, y + 1);
}

function outlined(g: G, text: string, x: number, y: number, size: number, color: string) {
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = INK;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

function bar(g: G, x: number, y: number, w: number, frac: number, color: string) {
  g.beginPath();
  g.roundRect(x - w / 2, y, w, 7, 3.5);
  g.fillStyle = INK;
  g.fill();
  g.beginPath();
  g.roundRect(x - w / 2 + 1.5, y + 1.5, Math.max(0, (w - 3) * frac), 4, 2);
  g.fillStyle = color;
  g.fill();
}

export class Renderer {
  private g: G;
  private decos = makeDecorations();
  private tiles = makeGroundTiles();
  private washes = makeWashes();
  private atmo = new Atmosphere();
  private w = 1;
  private h = 1;
  private dpr = 1;
  zoom = 1;
  camX = SPAWN.x;
  camY = SPAWN.y;

  constructor(private canvas: HTMLCanvasElement, private engine: BonkEngine) {
    this.g = canvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, dpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.zoom = Math.max(0.62, Math.min(1.5, Math.min(w, h) / 640, Math.max(w, h) / 900));
  }

  /** Canvas-relative CSS pixels → world units. */
  toWorld(sx: number, sy: number) {
    return { x: (sx - this.w / 2) / this.zoom + this.camX, y: (sy - this.h / 2) / this.zoom + this.camY };
  }

  draw(dt: number) {
    const { g, engine: e } = this;
    const p = e.player;
    const vw = this.w / this.zoom;
    const vh = this.h / this.zoom;
    const follow = 1 - Math.exp(-8 * dt);
    this.camX += (p.x + p.vx * 0.22 - this.camX) * follow;
    this.camY += (p.y - 20 + p.vy * 0.22 - this.camY) * follow;
    if (Math.hypot(p.x - this.camX, p.y - this.camY) > 700) {
      this.camX = p.x;
      this.camY = p.y;
    }
    const clampCam = (v: number, view: number) => (view >= WORLD ? WORLD / 2 : Math.max(view / 2, Math.min(WORLD - view / 2, v)));
    this.camX = clampCam(this.camX, vw);
    this.camY = clampCam(this.camY, vh);
    const cx = this.camX + e.camKick.x;
    const cy = this.camY + e.camKick.y;

    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = INK;
    g.fillRect(0, 0, this.w, this.h);
    g.save();
    g.translate(this.w / 2, this.h / 2);
    const zp = 1 + e.zoomPunch * 0.06;
    g.scale(this.zoom * zp, this.zoom * zp);
    const sh = e.shake;
    g.translate(-cx + (Math.random() - 0.5) * sh, -cy + (Math.random() - 0.5) * sh);
    g.lineJoin = 'round';

    const view: Rect = { x: cx - vw / 2 - 140, y: cy - vh / 2 - 60, w: vw + 280, h: vh + 220 };
    const visible = (x: number, y: number) => x > view.x && x < view.x + view.w && y > view.y && y < view.y + view.h;

    const nearPiece = (x: number, y: number) => x > view.x - 260 && x < view.x + view.w + 260 && y > view.y - 260 && y < view.y + view.h + 260;
    this.atmo.update(dt, { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh }, areaAt(cx, cy));
    this.ground(view, visible, nearPiece);

    // telegraphs and shockwaves sit on the ground
    for (const q of e.enemies) {
      if (q.dead || q.windup <= 0 || !visible(q.x, q.y)) continue;
      if (q.move === 'slam') {
        oval(g, q.x, q.y, 190, 190, 'rgba(255,40,40,0.18)', 0);
        g.beginPath();
        g.arc(q.x, q.y, 190 * (1 - q.windup / 0.85), 0, TAU);
        g.lineWidth = 5;
        g.strokeStyle = 'rgba(255,40,40,0.75)';
        g.stroke();
      } else if (q.move === 'charge') {
        g.save();
        g.translate(q.x, q.y);
        g.rotate(Math.atan2(p.y - q.y, p.x - q.x));
        g.fillStyle = 'rgba(255,40,40,0.22)';
        g.fillRect(0, -q.r, 340, q.r * 2);
        g.restore();
      }
    }
    for (const w of e.waves) {
      g.beginPath();
      g.arc(w.x, w.y, w.r, 0, TAU);
      g.lineWidth = 10 * (1 - w.r / w.max) + 3;
      g.strokeStyle = w.color;
      g.stroke();
    }

    // depth-sorted actors
    const actors: [number, () => void][] = [];
    for (const pc of PIECES) if (pc.layer === 'tall' && nearPiece(pc.x, pc.y)) actors.push([pc.y, () => pc.draw(g, e.time)]);
    for (const q of e.resources) if (!q.dead && visible(q.x, q.y)) actors.push([q.y, () => drawResource(g, q, e.time)]);
    for (const q of e.enemies) {
      if (q.dead || !visible(q.x, q.y)) continue;
      actors.push([q.y, () => this.enemy(q)]);
    }
    if (e.phase !== 'dead') {
      actors.push([p.y, () => {
        g.save();
        if (p.invuln > 0 && Math.floor(e.time * 14) % 2) g.globalAlpha = 0.55;
        drawHero(g, p.x, p.y, {
          facing: p.facing, walk: p.walk, moving: p.moving,
          swing: p.swing > 0 ? 1 - p.swing / p.swingDur : -1,
          weapon: e.weapon, flash: p.flash > 0, time: e.time,
        });
        g.restore();
      }]);
    } else {
      actors.push([p.y, () => {
        shadow(g, p.x, p.y + 10, 20);
        g.beginPath();
        g.roundRect(p.x - 17, p.y - 40, 34, 50, [17, 17, 4, 4]);
        g.fillStyle = '#b9bfd0';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = INK;
        g.stroke();
        outlined(g, 'RIP', p.x, p.y - 18, 13, '#fff');
      }]);
    }
    actors.sort((a, b) => a[0] - b[0]);
    for (const [, fn] of actors) fn();

    this.projectiles();

    for (const q of e.particles) {
      g.globalAlpha = Math.max(0, q.life / q.max);
      oval(g, q.x, q.y, q.size / 2 + 1, q.size / 2 + 1, q.color, 0);
    }
    g.globalAlpha = 1;

    // lighting: additive glows, then drifting ambient particles
    const lights: Light[] = [];
    if (e.phase === 'play') lights.push({ x: p.x, y: p.y - 14, r: 240, color: '255,236,180', a: 0.1 });
    for (const pc of PIECES) if (pc.light && nearPiece(pc.x, pc.y)) lights.push({ x: pc.x, y: pc.y + (pc.light.dy ?? 0), r: pc.light.r, color: pc.light.color, a: pc.light.a * (0.85 + Math.sin(e.time * 3 + pc.x) * 0.15) });
    for (const q of e.projectiles) lights.push({ x: q.x, y: q.y - 14, r: q.kind === 'taco' ? 120 : 80, color: q.kind === 'enemy' ? '255,90,90' : '255,220,120', a: 0.35 });
    for (const q of e.enemies) if (!q.dead && q.treasure && visible(q.x, q.y)) lights.push({ x: q.x, y: q.y - 14, r: 150, color: '255,215,90', a: 0.4 });
    for (const q of e.enemies) if (!q.dead && q.role === 'boss' && q.aggro && visible(q.x, q.y)) lights.push({ x: q.x, y: q.y - 30, r: 260, color: '255,60,60', a: 0.16 + Math.sin(e.time * 5) * 0.04 });
    for (const w of e.waves) lights.push({ x: w.x, y: w.y, r: w.r * 0.9 + 40, color: '255,200,120', a: 0.18 });
    this.atmo.drawLights(g, lights);
    this.atmo.drawMotes(g);

    // labels go on top so a reward is never hidden behind a tree
    for (const q of e.resources) {
      if (q.dead || !visible(q.x, q.y)) continue;
      const top = q.type === 'tree' ? q.y - 120 : q.y - 52;
      badge(g, q.x, top, q.reward);
      if (q.hp < q.maxHp) bar(g, q.x, top + 15, 44, q.hp / q.maxHp, '#ffd23f');
    }
    for (const q of e.enemies) if (!q.dead && visible(q.x, q.y)) this.enemyLabel(q);
    if (e.phase === 'play') {
      const frac = Math.max(0, Math.min(1, p.hp / e.stats.maxHp));
      bar(g, p.x, p.y - 66, 54, frac, frac < 0.3 ? '#ff5d5d' : '#4ade80');
    }
    // cooldown rings where trees / rocks are growing back
    for (const q of e.resources) {
      if (!q.dead || !visible(q.x, q.y)) continue;
      const total = RESPAWN[q.type];
      const frac = Math.max(0, Math.min(1, 1 - q.dead / total));
      const cy = q.y - (q.type === 'tree' ? 34 : 20);
      const R = 30;
      // stump / rubble
      oval(g, q.x, q.y + 4, q.type === 'tree' ? 16 : 22, 8, q.type === 'tree' ? '#7a5230' : '#7d8396', 3);
      // pulsing glow
      g.globalAlpha = 0.25 + Math.sin(e.time * 4 + q.x) * 0.1;
      oval(g, q.x, cy, R + 9, R + 9, q.type === 'tree' ? '#7ee081' : '#c3cad8', 0);
      g.globalAlpha = 1;
      oval(g, q.x, cy, R, R, 'rgba(30,18,40,0.82)', 3);
      g.lineCap = 'round';
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.arc(q.x, cy, R - 7, 0, TAU);
      g.stroke();
      g.strokeStyle = q.type === 'tree' ? '#62e06b' : '#ffd23f';
      g.beginPath();
      g.arc(q.x, cy, R - 7, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
      g.stroke();
      // a little sprout / pebble spinning on the ring tip
      const tip = -Math.PI / 2 + TAU * frac;
      oval(g, q.x + Math.cos(tip) * (R - 7), cy + Math.sin(tip) * (R - 7), 5, 5, '#fff', 0);
      outlined(g, `${Math.ceil(q.dead)}`, q.x, cy + 1, 22, '#fff');
    }
    for (const f of e.floaters) {
      g.globalAlpha = Math.min(1, f.life * 2.5);
      const age = f.age ?? 1;
      const pop = 1 + Math.max(0, 0.7 - age * 5) * (f.crit ? 1.4 : 1);
      g.save();
      g.translate(f.x, f.y);
      if (f.crit) g.rotate(Math.sin(age * 40) * Math.max(0, 0.18 - age * 0.4));
      outlined(g, f.text, 0, 0, f.size * pop, f.color);
      g.restore();
    }
    g.globalAlpha = 1;
    this.fxLayer();
    g.restore();
    this.atmo.drawScreen(g, this.w, this.h, e.time);
    for (const q of e.enemies) {
      if (!q.treasure || q.dead) continue;
      const sx = (q.x - cx) * this.zoom + this.w / 2;
      const sy = (q.y - cy) * this.zoom + this.h / 2;
      const m = 34;
      if (sx > m && sx < this.w - m && sy > m && sy < this.h - m) continue;
      const ax = Math.max(m, Math.min(this.w - m, sx));
      const ay = Math.max(m + 40, Math.min(this.h - m - 70, sy));
      g.save();
      g.translate(ax, ay);
      g.rotate(Math.atan2(sy - ay, sx - ax));
      g.scale(1 + Math.sin(e.time * 8) * 0.08, 1 + Math.sin(e.time * 8) * 0.08);
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(-10, -13);
      g.lineTo(-4, 0);
      g.lineTo(-10, 13);
      g.closePath();
      g.fillStyle = '#ffd23f';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.stroke();
      g.restore();
    }
    if (e.hurtFlash > 0) {
      const gr = g.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.25, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.65);
      gr.addColorStop(0, 'rgba(255,40,60,0)');
      gr.addColorStop(1, `rgba(255,40,60,${0.6 * e.hurtFlash})`);
      g.fillStyle = gr;
      g.fillRect(0, 0, this.w, this.h);
    }
    if (e.flash > 0) {
      g.fillStyle = `rgba(255,252,235,${Math.min(0.7, e.flash * 0.7)})`;
      g.fillRect(0, 0, this.w, this.h);
    }

    if (p.hp / e.stats.maxHp < 0.3 && e.phase === 'play') {
      const grad = g.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.3, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      grad.addColorStop(0, 'rgba(255,0,40,0)');
      grad.addColorStop(1, `rgba(255,0,40,${0.35 + Math.sin(e.time * 6) * 0.1})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, this.w, this.h);
    }
  }

  private ground(view: Rect, visible: (x: number, y: number) => boolean, nearPiece: (x: number, y: number) => boolean) {
    const { g, engine: e } = this;
    AREAS.forEach((a, i) => {
      if (a.x > view.x + view.w || a.x + AREA < view.x || a.y > view.y + view.h || a.y + AREA < view.y) return;
      g.fillStyle = this.tiles[i];
      g.fillRect(a.x, a.y, AREA, AREA);
      // big soft colour washes break up the repetition of the tile
      g.drawImage(this.washes[i], a.x, a.y, AREA, AREA);
    });

    for (const d of this.decos) {
      if (!visible(d.x, d.y)) continue;
      const a = AREAS[d.area];
      g.strokeStyle = a.detail;
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      if (d.v < 2) {
        g.beginPath();
        for (const [dx, h] of [[-6, 8], [0, 12], [6, 7]]) {
          g.moveTo(d.x + dx * 0.4, d.y);
          g.lineTo(d.x + dx * d.s + Math.sin(e.time * 1.8 + d.x * 0.04) * 2.2, d.y - h * d.s);
        }
        g.stroke();
      } else if (d.v === 2) oval(g, d.x, d.y, 6 * d.s, 3.5 * d.s, a.detail, 0);
      else if (d.v === 3) {
        if (d.area === 0) {
          for (let k = 0; k < 5; k++) oval(g, d.x + Math.cos((k / 5) * TAU) * 4, d.y + Math.sin((k / 5) * TAU) * 4, 3, 3, d.s > 1 ? '#fff' : '#ffb3d1', 0);
          oval(g, d.x, d.y, 2.5, 2.5, '#ffd23f', 0);
        } else if (d.area === 3) {
          oval(g, d.x, d.y, 11 * d.s, 5 * d.s, '#ff7a2f', 0);
          oval(g, d.x, d.y, 6 * d.s, 2.5 * d.s, '#ffc04d', 0);
        } else oval(g, d.x, d.y, 14 * d.s, 4 * d.s, 'rgba(255,255,255,0.45)', 0);
      }
    }

    // lakes, flower fields, ruin floors…
    for (const pc of PIECES) if (pc.layer === 'ground' && nearPiece(pc.x, pc.y)) pc.draw(g, e.time);

    // spawn pad
    oval(g, SPAWN.x, SPAWN.y + 10, 62, 34, '#d9c9a3', 0);
    oval(g, SPAWN.x, SPAWN.y + 10, 46, 24, '#efe2c0', 0);

    const wall = (r: Rect, area: number) => {
      const a = AREAS[area];
      g.fillStyle = a.wall;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = a.wallTop;
      const n = Math.ceil(Math.max(r.w, r.h) / 40);
      for (let k = 0; k < n; k++) {
        const horiz = r.w > r.h;
        g.beginPath();
        g.roundRect(
          horiz ? r.x + (k * r.w) / n + 3 : r.x + 7,
          horiz ? r.y + 4 : r.y + (k * r.h) / n + 3,
          horiz ? r.w / n - 6 : r.w - 14,
          horiz ? r.h - 18 : r.h / n - 6,
          9,
        );
        g.fill();
      }
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.strokeRect(r.x, r.y, r.w, r.h);
    };

    // locked areas are fogged until their gate opens
    AREAS.forEach((a, i) => {
      if (i <= e.bossesDown) return;
      g.fillStyle = 'rgba(22,12,40,0.55)';
      g.fillRect(a.x, a.y, AREA, AREA);
    });

    for (const r of WALLS) if (r.x < view.x + view.w && r.x + r.w > view.x && r.y < view.y + view.h && r.y + r.h > view.y) wall(r, areaAt(r.x + r.w / 2 - 1, r.y + r.h / 2 - 1));

    for (const gate of GATES) {
      const open = gate.index < e.bossesDown;
      const mx = gate.x + gate.w / 2;
      const my = gate.y + gate.h / 2;
      if (!visible(mx, my)) continue;
      if (open) {
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(gate.x, gate.y, gate.w, gate.h);
        continue;
      }
      const horiz = gate.w > gate.h;
      g.fillStyle = '#3d2c45';
      const bars = 9;
      for (let k = 0; k < bars; k++) {
        g.beginPath();
        if (horiz) g.roundRect(gate.x + 6 + k * (gate.w / bars), gate.y + 4, 12, gate.h - 8, 5);
        else g.roundRect(gate.x + 4, gate.y + 6 + k * (gate.h / bars), gate.w - 8, 12, 5);
        g.fill();
      }
      // padlock
      g.beginPath();
      g.arc(mx, my - 8, 11, Math.PI, 0);
      g.lineWidth = 6;
      g.strokeStyle = '#c9cfdd';
      g.stroke();
      g.beginPath();
      g.roundRect(mx - 18, my - 8, 36, 28, 7);
      g.fillStyle = '#ffd23f';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.stroke();
      oval(g, mx, my + 4, 4, 5, INK, 0);
      outlined(g, `Beat ${AREAS[gate.index].boss.name}`, mx, my + 38, 15, '#fff');
    }
  }

  /** Slash arcs, impact stars, shock rings, reward gems and the hero's pickup glow. */
  private fxLayer() {
    const { g, engine: e } = this;
    const p = e.player;
    g.lineCap = 'round';
    for (const f of e.fx) {
      const t = 1 - f.life / f.max; // 0 → 1
      if (f.type === 'ring') {
        g.globalAlpha = (1 - t) * 0.9;
        g.beginPath();
        g.ellipse(f.x, f.y, f.r * (0.2 + 0.8 * (1 - Math.pow(1 - t, 3))), f.r * 0.7 * (0.2 + 0.8 * (1 - Math.pow(1 - t, 3))), 0, 0, TAU);
        g.lineWidth = 7 * (1 - t) + 1.5;
        g.strokeStyle = f.color;
        g.stroke();
      } else if (f.type === 'star') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 1 - t;
        g.strokeStyle = f.color;
        for (let k = 0; k < 8; k++) {
          const a = f.a + (k / 8) * TAU;
          const r0 = f.r * 0.15 + f.r * 0.5 * t;
          const r1 = r0 + f.r * (k % 2 ? 0.35 : 0.6) * (1 - t * 0.5);
          g.lineWidth = (k % 2 ? 2 : 3.5) * (1 - t);
          g.beginPath();
          g.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0);
          g.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
          g.stroke();
        }
        const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.7);
        gr.addColorStop(0, 'rgba(255,255,255,0.8)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
        g.globalCompositeOperation = 'source-over';
      } else if (f.type === 'slash') {
        const arc = Math.min(f.arc, TAU - 0.01);
        const full = f.arc >= TAU - 0.01;
        const a0 = full ? f.a - Math.PI + t * TAU : f.a - arc / 2 + arc * t * 0.35;
        const a1 = full ? a0 + Math.PI * 1.3 : a0 + arc * (0.55 + 0.45 * Math.min(1, t * 3));
        g.globalCompositeOperation = 'lighter';
        for (const [w, al, rr] of [[16, 0.35, 0.86], [7, 0.9, 0.92], [2.5, 1, 0.95]] as const) {
          g.globalAlpha = al * (1 - t);
          g.beginPath();
          g.arc(f.x, f.y, f.r * rr, a0, a1);
          g.lineWidth = w * (1 - t * 0.6);
          g.strokeStyle = w < 3 ? '#ffffff' : f.color;
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.globalAlpha = 1;

    // gems
    g.globalCompositeOperation = 'lighter';
    for (const o of e.orbs) {
      if (o.age < o.delay) continue;
      const tr = g.createLinearGradient(o.ox, o.oy, o.x, o.y - 14);
      tr.addColorStop(0, 'rgba(255,255,255,0)');
      tr.addColorStop(1, o.color);
      g.strokeStyle = tr;
      g.lineWidth = o.size * 0.9;
      g.beginPath();
      g.moveTo(o.ox, o.oy);
      g.lineTo(o.x, o.y - 14);
      g.stroke();
      const r = o.size * 3;
      const gr = g.createRadialGradient(o.x, o.y - 14, 0, o.x, o.y - 14, r);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.25, o.color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(o.x - r, o.y - 14 - r, r * 2, r * 2);
    }
    // hero pickup pulse
    if (e.pulse > 0 && e.phase === 'play') {
      const r = 70 + (1 - e.pulse) * 40;
      const gr = g.createRadialGradient(p.x, p.y - 14, 0, p.x, p.y - 14, r);
      gr.addColorStop(0, `rgba(255,240,170,${0.45 * e.pulse})`);
      gr.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = gr;
      g.fillRect(p.x - r, p.y - 14 - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  private enemy(q: Enemy) {
    const { g, engine: e } = this;
    g.save();
    if (q.grow < 1) {
      g.translate(q.x, q.y);
      g.scale(q.grow, q.grow);
      g.translate(-q.x, -q.y);
    }
    if (q.squash > 0) {
      const s = q.squash * q.squash;
      const fy = q.y + (q.role === 'boss' ? 28 : 12);
      g.translate(q.x, fy);
      g.scale(1 + 0.3 * s, 1 - 0.26 * s);
      g.translate(-q.x, -fy);
    }
    if (q.role === 'boss') drawBoss(g, q, e.time);
    else drawWarrior(g, q, e.time);
    g.restore();
  }

  private enemyLabel(q: Enemy) {
    const { g } = this;
    const a = AREAS[q.area];
    const hpFrac = q.hp / q.maxHp;
    if (q.treasure) {
      outlined(g, '💰 TREASURE GOBLIN', q.x, q.y - 92, 14, '#ffe27a');
      bar(g, q.x, q.y - 76, 56, Math.max(0, (q.ttl ?? 0) / 18), '#ffd23f');
      if (q.reward) badge(g, q.x, q.y - 106, q.reward);
    } else if (q.role === 'warrior') {
      const y = q.y - 72;
      if (q.reward) badge(g, q.x, y - 8, q.reward);
      bar(g, q.x, y + 7, 42, hpFrac, '#ff5d5d');
    } else if (q.role === 'special') {
      const y = q.y - 102;
      outlined(g, `★ ${a.special}`, q.x, y - 28, 15, '#ffd23f');
      g.font = `800 12px ${FONT}`;
      const text = 'WEAPON / UPGRADE';
      const w = g.measureText(text).width + 18;
      g.beginPath();
      g.roundRect(q.x - w / 2, y - 18, w, 20, 10);
      g.fillStyle = '#6d28d9';
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#ffd23f';
      g.stroke();
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, q.x, y - 7);
      bar(g, q.x, y + 7, 62, hpFrac, '#c084fc');
    } else {
      outlined(g, a.boss.name, q.x, q.y - 146, 19, '#ff8a8a');
      bar(g, q.x, q.y - 132, 110, hpFrac, '#ff3d5a');
    }
    if (q.windup > 0 && q.role !== 'boss') outlined(g, '‼', q.x + 28, q.y - 46, 22, '#ffdd00');
  }

  private projectiles() {
    const { g, engine: e } = this;
    for (const q of e.projectiles) {
      if (q.kind === 'enemy') {
        oval(g, q.x, q.y - 16, q.r, q.r, q.color);
        oval(g, q.x - q.r * 0.3, q.y - 16 - q.r * 0.3, q.r * 0.3, q.r * 0.3, '#fff', 0);
        continue;
      }
      g.save();
      g.translate(q.x, q.y - 14);
      if (q.kind === 'banana') {
        g.rotate(q.age * 18);
        g.translate(-27, 0);
        drawWeapon(g, 'banana');
      } else if (q.kind === 'plunger') {
        g.rotate(Math.atan2(q.vy, q.vx));
        g.translate(-46, 0);
        drawWeapon(g, 'plunger');
      } else {
        g.rotate(q.age * 12);
        g.beginPath();
        g.arc(0, 4, 13, Math.PI, 0);
        g.closePath();
        g.fillStyle = '#f4b942';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = INK;
        g.stroke();
        oval(g, -4, -3, 4, 3, '#6fbf4a', 1.5);
        oval(g, 4, -2, 4, 3, '#e4574c', 1.5);
      }
      g.restore();
    }
  }

  drawMinimap(canvas: HTMLCanvasElement) {
    const e = this.engine;
    const size = Math.round(canvas.clientWidth * this.dpr);
    if (!size) return;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const g = canvas.getContext('2d')!;
    const s = size / WORLD;
    g.setTransform(s, 0, 0, s, 0, 0);
    AREAS.forEach((a, i) => {
      g.fillStyle = a.map;
      g.fillRect(a.x, a.y, AREA, AREA);
      if (i > e.bossesDown) {
        g.fillStyle = 'rgba(22,12,40,0.7)';
        g.fillRect(a.x, a.y, AREA, AREA);
        // padlock
        const mx = a.x + AREA / 2;
        const my = a.y + AREA / 2;
        g.beginPath();
        g.arc(mx, my - 80, 110, Math.PI, 0);
        g.lineWidth = 60;
        g.strokeStyle = '#ffd23f';
        g.stroke();
        g.fillStyle = '#ffd23f';
        g.fillRect(mx - 180, my - 80, 360, 280);
      }
    });
    g.fillStyle = INK;
    for (const r of WALLS) g.fillRect(r.x, r.y, r.w, r.h);
    for (const gate of GATES) {
      if (gate.index < e.bossesDown) continue;
      g.fillStyle = '#ff4d4d';
      g.fillRect(gate.x, gate.y, gate.w, gate.h);
    }
    const dot = (x: number, y: number, r: number, color: string) => {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fillStyle = color;
      g.fill();
    };
    for (const q of e.resources) if (!q.dead && q.area <= e.bossesDown) dot(q.x, q.y, 20, q.type === 'tree' ? '#1f6b34' : '#6b7186');
    for (const q of e.enemies) {
      if (q.dead || q.area > e.bossesDown) continue;
      if (q.role === 'warrior') dot(q.x, q.y, 30, '#d62839');
      else if (q.role === 'special') {
        dot(q.x, q.y, 70, '#ffd23f');
        dot(q.x, q.y, 42, '#7c3aed');
      } else {
        dot(q.x, q.y, 105, '#fff');
        dot(q.x, q.y, 80, '#d00032');
      }
    }
    dot(SPAWN.x, SPAWN.y, 40, 'rgba(255,255,255,0.7)');
    dot(e.player.x, e.player.y, 85, INK);
    dot(e.player.x, e.player.y, 55 + Math.sin(e.time * 6) * 8, '#3a86ff');
  }
}

/** Card art for the arcade hub. */
export function drawCardArt(canvas: HTMLCanvasElement) {
  canvas.width = 640;
  canvas.height = 360;
  const g = canvas.getContext('2d')!;
  g.fillStyle = AREAS[0].ground;
  g.fillRect(0, 0, 640, 360);
  g.scale(2, 2);
  g.lineJoin = 'round';
  oval(g, 80, 130, 90, 40, AREAS[0].ground2, 0);
  oval(g, 250, 60, 90, 40, AREAS[0].ground2, 0);
  const tree = (x: number, y: number) =>
    drawResource(g, { type: 'tree', area: 0, x, y, r: 17, hp: 1, maxHp: 1, reward: { kind: 'maxHp', amount: 8, rare: false }, dead: 0, shake: 0, grow: 1 }, 0);
  tree(46, 130);
  drawResource(g, { type: 'rock', area: 0, x: 266, y: 146, r: 26, hp: 1, maxHp: 1, reward: { kind: 'damage', amount: 2, rare: false }, dead: 0, shake: 0, grow: 1 }, 0);
  badge(g, 46, 18, { kind: 'maxHp', amount: 8, rare: false });
  badge(g, 266, 96, { kind: 'damage', amount: 2, rare: false });
  g.save();
  g.translate(150, 132);
  g.scale(1.5, 1.5);
  drawHero(g, 0, 0, { facing: 0.2, walk: 0, moving: false, swing: -1, weapon: 'chicken', flash: false, time: 0.4 });
  g.restore();
  drawBoss(g, { area: 0, x: 244, y: 62, facing: Math.PI, walk: 0, windup: 0, flash: 0, aggro: true } as Enemy, 0);
}
