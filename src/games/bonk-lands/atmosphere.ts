/** Ground textures, per-land colour grading, glowing lights and drifting ambient particles. */
import { AREAS } from './config';
import { mulberry } from './world-rng';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const TILE = 384;

export interface Light {
  x: number;
  y: number;
  r: number;
  color: string; // "r,g,b"
  a: number;
}

// ------------------------------------------------------------------ ground

/** One seamless, speckled tile per land. */
export function makeGroundTiles(): CanvasPattern[] {
  const out: CanvasPattern[] = [];
  AREAS.forEach((a, area) => {
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const g = c.getContext('2d')!;
    const rnd = mulberry(900 + area * 31);
    g.fillStyle = a.ground;
    g.fillRect(0, 0, TILE, TILE);
    // draws a feature at every wrapped offset so the tile repeats without seams
    const wrap = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => {
      for (const dx of [-TILE, 0, TILE]) {
        for (const dy of [-TILE, 0, TILE]) {
          const px = x + dx;
          const py = y + dy;
          if (px > -r && px < TILE + r && py > -r && py < TILE + r) draw(px, py);
        }
      }
    };
    const blob = (color: string, n: number, minR: number, maxR: number, alpha: number) => {
      for (let i = 0; i < n; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const r = minR + rnd() * (maxR - minR);
        wrap(x, y, r, (px, py) => {
          const gr = g.createRadialGradient(px, py, 0, px, py, r);
          gr.addColorStop(0, color);
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalAlpha = alpha;
          g.fillStyle = gr;
          g.beginPath();
          g.arc(px, py, r, 0, TAU);
          g.fill();
        });
      }
      g.globalAlpha = 1;
    };
    const dots = (color: string, n: number, minR: number, maxR: number, alpha: number) => {
      g.fillStyle = color;
      g.globalAlpha = alpha;
      for (let i = 0; i < n; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const r = minR + rnd() * (maxR - minR);
        wrap(x, y, r, (px, py) => {
          g.beginPath();
          g.ellipse(px, py, r, r * 0.65, 0, 0, TAU);
          g.fill();
        });
      }
      g.globalAlpha = 1;
    };
    blob(a.ground2, 9, 60, 120, 0.5);
    // flat, crisp-edged tonal patches give the stylised low-poly 3D look
    for (let i = 0; i < 7; i++) {
      const x = rnd() * TILE; const y = rnd() * TILE; const r = 45 + rnd() * 70;
      const sides = 7 + Math.floor(rnd() * 3);
      const rr = Array.from({ length: sides }, () => 0.7 + rnd() * 0.5);
      wrap(x, y, r * 1.3, (px, py) => {
        g.beginPath();
        for (let k = 0; k < sides; k++) {
          const ang = (k / sides) * TAU;
          g[k ? 'lineTo' : 'moveTo'](px + Math.cos(ang) * r * rr[k] * 1.1, py + Math.sin(ang) * r * rr[k] * 0.8);
        }
        g.closePath();
        g.fillStyle = i % 3 === 0 ? 'rgba(255,255,230,0.09)' : 'rgba(10,40,30,0.1)';
        g.fill();
      });
    }
    blob(a.detail, 6, 40, 90, 0.2);
    dots(a.ground2, 160, 1.5, 4.5, 0.6);
    dots(a.detail, 90, 1.2, 3.4, 0.4);

    if (area === 0) {
      // lush grass: tiny blades + lighter sun-kissed patches
      blob('#c6f08a', 5, 50, 100, 0.22);
      g.strokeStyle = '#5ea53a';
      g.lineCap = 'round';
      g.lineWidth = 1.6;
      for (let i = 0; i < 150; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const h = 4 + rnd() * 6;
        wrap(x, y, 12, (px, py) => {
          g.globalAlpha = 0.55;
          g.beginPath();
          g.moveTo(px - 2, py);
          g.lineTo(px - 3, py - h);
          g.moveTo(px, py);
          g.lineTo(px + 0.5, py - h - 2);
          g.moveTo(px + 2, py);
          g.lineTo(px + 3.5, py - h + 1);
          g.stroke();
        });
      }
      g.globalAlpha = 1;
    } else if (area === 1) {
      // wind-rippled sand
      blob('#fff0b8', 6, 50, 110, 0.2);
      g.lineCap = 'round';
      for (let i = 0; i < 30; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const w = 30 + rnd() * 50;
        wrap(x, y, w, (px, py) => {
          g.strokeStyle = rnd() > 0.5 ? 'rgba(180,130,60,0.28)' : 'rgba(255,245,205,0.4)';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(px - w, py);
          g.quadraticCurveTo(px - w / 2, py - 7, px, py);
          g.quadraticCurveTo(px + w / 2, py + 7, px + w, py);
          g.stroke();
        });
      }
    } else if (area === 2) {
      // fresh snow: soft blue shadows + glittering crystals
      blob('#bcdcf2', 8, 50, 100, 0.35);
      blob('#ffffff', 6, 40, 90, 0.45);
      g.fillStyle = '#fff';
      for (let i = 0; i < 70; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        wrap(x, y, 4, (px, py) => {
          g.globalAlpha = 0.5 + rnd() * 0.5;
          g.fillRect(px - 1, py - 1, 2, 2);
        });
      }
      g.globalAlpha = 1;
    } else {
      // scorched rock with faintly glowing cracks
      blob('#2a1c27', 7, 50, 110, 0.4);
      g.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        let x = rnd() * TILE;
        let y = rnd() * TILE;
        let ang = rnd() * TAU;
        const pts: [number, number][] = [[x, y]];
        for (let k = 0; k < 5; k++) {
          ang += (rnd() - 0.5) * 1.4;
          x += Math.cos(ang) * (14 + rnd() * 18);
          y += Math.sin(ang) * (14 + rnd() * 18);
          pts.push([x, y]);
        }
        for (const dx of [-TILE, 0, TILE]) {
          for (const dy of [-TILE, 0, TILE]) {
            g.beginPath();
            pts.forEach(([px, py], j) => (j ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)));
            g.strokeStyle = 'rgba(20,8,16,0.65)';
            g.lineWidth = 4;
            g.stroke();
            g.strokeStyle = 'rgba(255,110,40,0.5)';
            g.lineWidth = 1.5;
            g.stroke();
          }
        }
      }
    }
    out.push(g.createPattern(c, 'repeat')!);
  });
  return out;
}

/** Big soft colour washes baked once into a small image per land (they never change). */
export function makeWashes(): HTMLCanvasElement[] {
  const S = 400;
  const k = S / 1600;
  return AREAS.map((a, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    for (let n = 0; n < 16; n++) {
      const bx = ((n * 617 + i * 211) % 1600) * k;
      const by = ((n * 389 + i * 97) % 1600) * k;
      const rr = (190 + (n % 4) * 60) * k;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, rr);
      gr.addColorStop(0, n % 3 ? a.ground2 : a.detail);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = n % 3 ? 0.4 : 0.16;
      g.fillStyle = gr;
      g.fillRect(bx - rr, by - rr, rr * 2, rr * 2);
    }
    return c;
  });
}

// ------------------------------------------------------------------ ambient particles

type Kind = 'firefly' | 'petal' | 'sand' | 'dust' | 'snow' | 'ember' | 'ash';
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  p: number;
  kind: Kind;
}

const KINDS: Kind[][] = [['firefly', 'firefly', 'petal'], ['sand', 'sand', 'dust'], ['snow', 'snow', 'snow'], ['ember', 'ember', 'ash']];
const GRADE: [number, number, number, number][] = [
  [255, 226, 150, 0.2], // sunny meadow
  [255, 170, 90, 0.22], // hot desert
  [150, 195, 255, 0.24], // frozen peaks
  [255, 90, 60, 0.22], // volcano
];

export class Atmosphere {
  private motes: Mote[] = [];
  private area = -1;
  private grade = [255, 226, 150, 0.2];
  private vignette: HTMLCanvasElement | null = null;
  private vw = 0;
  private vh = 0;

  private spawn(view: { x: number; y: number; w: number; h: number }, area: number, anywhere = true): Mote {
    const kind = KINDS[area][Math.floor(Math.random() * 3)];
    const m: Mote = { x: 0, y: 0, vx: 0, vy: 0, s: 0.6 + Math.random() * 0.8, p: Math.random() * 6, kind };
    m.x = view.x + Math.random() * view.w;
    m.y = view.y + Math.random() * view.h;
    if (!anywhere) {
      if (kind === 'snow' || kind === 'petal' || kind === 'ash') m.y = view.y - 10;
      else if (kind === 'ember') m.y = view.y + view.h + 10;
      else if (kind === 'sand') m.x = view.x - 20;
    }
    switch (kind) {
      case 'firefly': m.vx = (Math.random() - 0.5) * 14; m.vy = (Math.random() - 0.5) * 14; break;
      case 'petal': m.vx = 25 + Math.random() * 25; m.vy = 24 + Math.random() * 20; break;
      case 'sand': m.vx = 420 + Math.random() * 260; m.vy = 18 + Math.random() * 20; break;
      case 'dust': m.vx = 60 + Math.random() * 50; m.vy = -6; break;
      case 'snow': m.vx = -18 + Math.random() * 30; m.vy = 45 + Math.random() * 55; break;
      case 'ember': m.vx = (Math.random() - 0.3) * 24; m.vy = -(40 + Math.random() * 70); break;
      case 'ash': m.vx = 20 + Math.random() * 20; m.vy = 26 + Math.random() * 20; break;
    }
    return m;
  }

  update(dt: number, view: { x: number; y: number; w: number; h: number }, area: number) {
    if (area !== this.area) {
      this.area = area;
      this.motes = [];
    }
    const want = Math.round(Math.min(90, (view.w * view.h) / (area === 0 ? 30000 : area === 2 ? 14000 : 12000)));
    while (this.motes.length < want) this.motes.push(this.spawn(view, area));
    this.motes.length = Math.min(this.motes.length, want);
    const pad = 40;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.p += dt;
      m.x += (m.vx + (m.kind === 'firefly' ? Math.sin(m.p * 1.3) * 12 : m.kind === 'snow' ? Math.sin(m.p * 1.6) * 16 : 0)) * dt;
      m.y += (m.vy + (m.kind === 'firefly' ? Math.cos(m.p * 1.1) * 10 : 0)) * dt;
      if (m.x < view.x - pad || m.x > view.x + view.w + pad || m.y < view.y - pad || m.y > view.y + view.h + pad) this.motes[i] = this.spawn(view, area, false);
    }
    const target = GRADE[area];
    const k = 1 - Math.exp(-2 * dt);
    for (let i = 0; i < 4; i++) this.grade[i] += (target[i] - this.grade[i]) * k;
  }

  /** In world space, above the actors. */
  drawMotes(g: G) {
    for (const m of this.motes) {
      const tw = 0.5 + Math.sin(m.p * 3 + m.s * 5) * 0.5;
      if (m.kind === 'firefly') {
        g.globalCompositeOperation = 'lighter';
        const r = 9 * m.s;
        const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
        gr.addColorStop(0, `rgba(255,245,150,${0.5 * tw + 0.1})`);
        gr.addColorStop(1, 'rgba(255,230,90,0)');
        g.fillStyle = gr;
        g.fillRect(m.x - r, m.y - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over';
      } else if (m.kind === 'petal') {
        g.save();
        g.translate(m.x, m.y);
        g.rotate(m.p * 2);
        g.fillStyle = m.s > 1 ? '#ffc2dc' : '#b9f08a';
        g.globalAlpha = 0.85;
        g.beginPath();
        g.ellipse(0, 0, 5 * m.s, 2.6 * m.s * Math.abs(Math.cos(m.p * 3)) + 0.8, 0, 0, TAU);
        g.fill();
        g.restore();
      } else if (m.kind === 'sand') {
        g.globalAlpha = 0.3;
        g.strokeStyle = '#fff3c9';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(m.x, m.y);
        g.lineTo(m.x - 26 * m.s, m.y - 2);
        g.stroke();
      } else if (m.kind === 'dust') {
        g.globalAlpha = 0.3;
        g.fillStyle = '#fff0c0';
        g.beginPath();
        g.arc(m.x, m.y, 1.8 * m.s, 0, TAU);
        g.fill();
      } else if (m.kind === 'snow') {
        g.globalAlpha = 0.85;
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(m.x, m.y, 1.6 * m.s + 0.4, 0, TAU);
        g.fill();
      } else if (m.kind === 'ember') {
        g.globalCompositeOperation = 'lighter';
        const r = 9 * m.s;
        const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
        gr.addColorStop(0, `rgba(255,190,80,${0.6 + tw * 0.3})`);
        gr.addColorStop(0.35, 'rgba(255,110,30,0.4)');
        gr.addColorStop(1, 'rgba(255,60,10,0)');
        g.fillStyle = gr;
        g.fillRect(m.x - r, m.y - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over';
      } else {
        g.globalAlpha = 0.35;
        g.fillStyle = '#9a8a96';
        g.beginPath();
        g.arc(m.x, m.y, 1.6 * m.s, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  /** Additive glow in world space. */
  drawLights(g: G, lights: Light[]) {
    if (!lights.length) return;
    g.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      gr.addColorStop(0, `rgba(${l.color},${l.a})`);
      gr.addColorStop(0.5, `rgba(${l.color},${l.a * 0.35})`);
      gr.addColorStop(1, `rgba(${l.color},0)`);
      g.fillStyle = gr;
      g.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** Screen space: colour grade, soft sun shafts and a vignette. */
  drawScreen(g: G, w: number, h: number, time: number) {
    const [r, gg, b, a] = this.grade;
    g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${a * 0.32})`;
    g.fillRect(0, 0, w, h);
    if (this.area === 0 || this.area === 2) {
      for (let i = 0; i < 2; i++) {
        const sx = ((i * 0.37 + time * 0.004) % 1.3) * w - w * 0.15;
        const gr = g.createLinearGradient(sx, 0, sx + h * 0.5, h);
        gr.addColorStop(0, 'rgba(255,248,210,0.12)');
        gr.addColorStop(1, 'rgba(255,245,200,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(sx, 0);
        g.lineTo(sx + 90 + i * 30, 0);
        g.lineTo(sx + 90 + i * 30 + h * 0.5, h);
        g.lineTo(sx + h * 0.5, h);
        g.fill();
      }
    }
    if (!this.vignette || this.vw !== w || this.vh !== h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const vg = c.getContext('2d')!;
      const gr = vg.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      gr.addColorStop(0, 'rgba(18,6,28,0)');
      gr.addColorStop(1, 'rgba(18,6,28,0.5)');
      vg.fillStyle = gr;
      vg.fillRect(0, 0, w, h);
      this.vignette = c;
      this.vw = w;
      this.vh = h;
    }
    g.drawImage(this.vignette, 0, 0, w, h);
  }
}
