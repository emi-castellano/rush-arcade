import * as THREE from 'three';
import { AREA, AREAS, REWARD_COLOR, RESPAWN, SPAWN, WEAPONS, WORLD, type Reward, type RewardKind } from './config';
import { INK, oval } from './art';
import { fmtReward, type BonkEngine, type Enemy, type Projectile, type Resource } from './engine';
import { Atmosphere, makeGroundTiles, makeWashes, type Light } from './atmosphere';
import { HEAL_ZONES, PIECES } from './landmarks';
import { buildBoss, buildGoblin, buildHero, buildProjectile, buildRock, buildStump, buildTree, mat, setFlash, type Rig } from './models';
import { buildGates, buildPiece, buildWalls, type GateRig } from './scenery3d';
import { GATES, WALLS, areaAt, makeDecorations } from './world';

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


const EL = (60 * Math.PI) / 180; // camera elevation
const FOV = 26;
const K = Math.cos(EL);
const HERO_SCALE = 1.2; // how much a height unit shows up on screen, relative to a ground unit

const AREA_LIGHT = [
  { sky: '#dff1ff', ground: '#7fa05a', sun: '#fff0d0', sunI: 2.2, hemiI: 1.15 },
  { sky: '#fff1cf', ground: '#c99f58', sun: '#ffe3a8', sunI: 2.5, hemiI: 1.1 },
  { sky: '#e8f4ff', ground: '#a9c6e0', sun: '#fff6e8', sunI: 2.5, hemiI: 1.9 },
  { sky: '#e0b4b8', ground: '#6a4854', sun: '#ffc08a', sunI: 2.0, hemiI: 1.45 },
];

interface Pooled<T> {
  rig: T;
  key: string;
  flash: boolean;
}

export class Renderer {
  private g: G; // overlay: labels, bars, floaters
  private glow: HTMLCanvasElement; // additive-looking lights, particles and fx
  private gg: G;
  private gl: HTMLCanvasElement;
  private three: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(FOV, 1, 20, 6000);
  private sun = new THREE.DirectionalLight('#fff0d0', 2.2);
  private hemi = new THREE.HemisphereLight('#dff1ff', '#7fa05a', 1.15);
  private atmo = new Atmosphere();
  private decos = makeDecorations();
  private tiles = makeGroundTiles();
  private washes = makeWashes();
  private w = 1;
  private h = 1;
  private dpr = 1;
  private gdpr = 1;
  zoom = 1;
  camX = SPAWN.x;
  camY = SPAWN.y;
  private pxPerUnit = 1;
  private tmp = new THREE.Vector3();
  private lightMix = { ...AREA_LIGHT[0], skyC: new THREE.Color(), groundC: new THREE.Color(), sunC: new THREE.Color() };

  private hero = buildHero();
  private grave = new THREE.Group();
  private enemies = new Map<Enemy, Pooled<Rig>>();
  private resources = new Map<Resource, { tree: THREE.Group; stump: THREE.Group; sway: THREE.Object3D; h: number }>();
  private shots = new Map<Projectile, THREE.Group>();
  private yaws = new WeakMap<object, number>();
  private ticks: ((t: number) => void)[] = [];
  private gates: GateRig[] = [];
  private fogs: THREE.Mesh[] = [];
  private piecesNear: { obj: THREE.Object3D; x: number; y: number }[] = [];

  constructor(private canvas: HTMLCanvasElement, private engine: BonkEngine) {
    this.g = canvas.getContext('2d')!;
    const parent = canvas.parentElement!;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    const layer = (blend?: string) => {
      const c = document.createElement('canvas');
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block';
      if (blend) c.style.mixBlendMode = blend;
      parent.insertBefore(c, canvas);
      return c;
    };
    this.gl = layer();
    this.glow = layer('screen');
    this.gg = this.glow.getContext('2d')!;
    // the overlay must sit above the WebGL layers
    canvas.style.position = 'relative';

    this.three = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, powerPreference: 'high-performance' });
    this.three.shadowMap.enabled = true;
    this.three.shadowMap.type = THREE.PCFSoftShadowMap;
    this.three.outputColorSpace = THREE.SRGBColorSpace;
    this.three.setClearColor('#2b1d2e');
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const sc = this.sun.shadow.camera;
    sc.left = -1150; sc.right = 1150; sc.top = 1150; sc.bottom = -1150; sc.near = 50; sc.far = 3000;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 1.2;

    this.buildWorld();
    this.scene.add(this.hero.root);
    this.hero.setWeapon('chicken');
    // gravestone for the dead hero
    const stone = new THREE.Mesh(new THREE.BoxGeometry(34, 46, 12), mat('#b9bfd0'));
    stone.position.y = 23;
    stone.castShadow = true;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 12, 12, 1, false, 0, Math.PI), mat('#b9bfd0'));
    top.rotation.set(Math.PI / 2, 0, 0);
    top.rotation.order = 'XYZ';
    top.position.y = 46;
    this.grave.add(stone, top);
    this.grave.visible = false;
    this.scene.add(this.grave);
  }

  dispose() {
    this.three.dispose();
    this.gl.remove();
    this.glow.remove();
  }

  // ------------------------------------------------------------ world construction
  private buildWorld() {
    const aniso = Math.min(8, this.three.capabilities.getMaxAnisotropy());
    const tex = Math.min(2048, this.three.capabilities.maxTextureSize);
    AREAS.forEach((a, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = tex;
      const g = c.getContext('2d')!;
      const s = tex / AREA;
      g.scale(s, s);
      g.translate(-a.x, -a.y);
      g.lineJoin = 'round';
      g.fillStyle = this.tiles[i];
      g.fillRect(a.x, a.y, AREA, AREA);
      g.drawImage(this.washes[i], a.x, a.y, AREA, AREA);
      for (const d of this.decos) {
        if (d.area !== i) continue;
        g.strokeStyle = a.detail;
        g.lineWidth = 2.5;
        g.lineCap = 'round';
        if (d.v < 2) {
          g.beginPath();
          for (const [dx, h] of [[-6, 8], [0, 12], [6, 7]]) {
            g.moveTo(d.x + dx * 0.4, d.y);
            g.lineTo(d.x + dx * d.s, d.y - h * d.s);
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
      for (const pc of PIECES) if (pc.layer === 'ground' && pc.area === i) pc.draw(g, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(AREA, AREA), new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(a.x + AREA / 2, 0, a.y + AREA / 2);
      m.receiveShadow = true;
      this.scene.add(m);
      // locked lands are veiled until their gate opens
      const fog = new THREE.Mesh(new THREE.PlaneGeometry(AREA, AREA), new THREE.MeshBasicMaterial({ color: '#160c28', transparent: true, opacity: 0.55, depthWrite: false }));
      fog.rotation.x = -Math.PI / 2;
      fog.position.set(a.x + AREA / 2, 0.8, a.y + AREA / 2);
      fog.renderOrder = 2;
      this.scene.add(fog);
      this.fogs.push(fog);
    });
    // a dark skirt around the world so nothing shows through at the edges
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 3, WORLD * 3), new THREE.MeshBasicMaterial({ color: '#241829' }));
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(WORLD / 2, -2, WORLD / 2);
    this.scene.add(skirt);

    this.scene.add(buildWalls());
    this.gates = buildGates();
    for (const gt of this.gates) this.scene.add(gt.group);
    for (const pc of PIECES) {
      const b = buildPiece(pc);
      if (!b) continue;
      this.scene.add(b.obj);
      this.piecesNear.push({ obj: b.obj, x: pc.x, y: pc.y });
      if (b.tick) this.ticks.push(b.tick);
    }
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.matchMedia('(pointer: coarse)').matches ? 1.6 : 2, dpr);
    this.gdpr = Math.min(1.25, this.dpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.glow.width = Math.round(w * this.gdpr);
    this.glow.height = Math.round(h * this.gdpr);
    this.three.setPixelRatio(this.dpr);
    this.three.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    // pulled back so the hero, trees and rocks read smaller and the lands feel bigger
    this.zoom = Math.max(0.62, Math.min(1.15, Math.min(w, h) / 720, Math.max(w, h) / 1050));
  }

  /** Canvas-relative CSS pixels → world units (ray against the ground plane). */
  toWorld(sx: number, sy: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1), this.cam);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return hit ? { x: hit.x, y: hit.z } : { x: this.camX, y: this.camY };
  }

  /** World point (ground x, height, ground y) → CSS pixels. */
  private P(x: number, hgt: number, y: number) {
    const v = this.tmp.set(x, hgt, y).project(this.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h };
  }

  /** Draw in world units, pinned to the ground at (x, y), keeping the ground's perspective squash. */
  private ground(g: G, x: number, y: number, dpr: number) {
    const o = this.P(x, 0, y);
    const px = this.P(x + 40, 0, y);
    const py = this.P(x, 0, y + 40);
    const a = (px.x - o.x) / 40;
    const b = (px.y - o.y) / 40;
    const c = (py.x - o.x) / 40;
    const d = (py.y - o.y) / 40;
    g.setTransform(dpr * a, dpr * b, dpr * c, dpr * d, dpr * (o.x - a * x - c * y), dpr * (o.y - b * x - d * y));
  }

  /** Draw unsquashed (text, rings, sparks) at the screen position of ground point (x, y). */
  private label(g: G, x: number, y: number, dpr: number) {
    const o = this.P(x, 0, y);
    const s = this.pxPerUnit;
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (o.x - s * x), dpr * (o.y - s * y));
  }

  /** Turn toward `target` along the shortest way, so characters swivel instead of snapping. */
  private yaw(key: object, target: number, dt: number, rate = 16) {
    const cur = this.yaws.get(key);
    if (cur === undefined) {
      this.yaws.set(key, target);
      return target;
    }
    let d = (target - cur) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    const next = cur + d * Math.min(1, dt * rate);
    this.yaws.set(key, next);
    return next;
  }

  private visibleFn(cx: number, cy: number) {
    const vw = this.w / this.zoom;
    const vh = this.h / this.zoom;
    return (x: number, y: number) => Math.abs(x - cx) < vw * 0.62 + 180 && Math.abs(y - cy) < vh * 0.85 + 260;
  }

  draw(dt: number) {
    const { g, gg, engine: e } = this;
    const p = e.player;
    const vw = this.w / this.zoom;
    const vh = this.h / this.zoom;
    const follow = 1 - Math.exp(-11 * dt);
    this.camX += (p.x + p.vx * 0.1 - this.camX) * follow;
    this.camY += (p.y + p.vy * 0.1 - this.camY) * follow;
    if (Math.hypot(p.x - this.camX, p.y - this.camY) > 700) {
      this.camX = p.x;
      this.camY = p.y;
    }
    const clampCam = (v: number, view: number) => (view >= WORLD ? WORLD / 2 : Math.max(view / 2 - 60, Math.min(WORLD - view / 2 + 60, v)));
    this.camX = clampCam(this.camX, vw);
    this.camY = clampCam(this.camY, vh * 0.9);
    const sh = e.shake;
    const cx = this.camX + e.camKick.x + (Math.random() - 0.5) * sh;
    const cy = this.camY + e.camKick.y + (Math.random() - 0.5) * sh;

    // ---- camera: a tilted, slightly zoomed-out chase view
    const zp = 1 + e.zoomPunch * 0.06;
    const dist = this.h / (2 * Math.tan((FOV * Math.PI) / 360) * this.zoom * zp * 1.5);
    this.pxPerUnit = this.h / (2 * dist * Math.tan((FOV * Math.PI) / 360));
    this.cam.position.set(cx, dist * Math.sin(EL), cy + dist * Math.cos(EL) + 40 / this.zoom);
    this.cam.lookAt(cx, 0, cy + 40 / this.zoom);
    this.cam.updateMatrixWorld();

    const area = areaAt(this.camX, this.camY);
    this.updateLights(dt, area, cx, cy);
    const visible = this.visibleFn(cx, cy);
    this.syncScene(visible, Math.min(0.05, dt));
    this.three.render(this.scene, this.cam);

    // ---------------------------------------------------------------- 2D overlay
    const dpr = this.dpr;
    const gdpr = this.gdpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    gg.setTransform(1, 0, 0, 1, 0, 0);
    gg.clearRect(0, 0, this.glow.width, this.glow.height);
    g.lineJoin = 'round';
    this.atmo.update(dt, { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh }, area);

    // telegraphs and shockwaves lie on the ground
    for (const q of e.enemies) {
      if (q.dead || q.windup <= 0 || !visible(q.x, q.y)) continue;
      this.ground(g, q.x, q.y, dpr);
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
      this.ground(g, w.x, w.y, dpr);
      g.beginPath();
      g.arc(w.x, w.y, w.r, 0, TAU);
      g.lineWidth = 10 * (1 - w.r / w.max) + 3;
      g.strokeStyle = w.color;
      g.stroke();
    }

    // particles
    for (const q of e.particles) {
      if (!visible(q.x, q.y)) continue;
      this.label(g, q.x, q.y, dpr);
      g.globalAlpha = Math.max(0, q.life / q.max);
      oval(g, q.x, q.y, q.size / 2 + 1, q.size / 2 + 1, q.color, 0);
    }
    g.globalAlpha = 1;

    // lights, drifting motes and fx live on the screen-blended glow layer
    const lights: Light[] = [];
    if (e.phase === 'play') lights.push({ x: p.x, y: p.y - 14, r: 200, color: '255,236,180', a: 0.08 });
    for (const pc of PIECES) if (pc.light && visible(pc.x, pc.y)) lights.push({ x: pc.x, y: pc.y + (pc.light.dy ?? 0) * 0.55, r: pc.light.r, color: pc.light.color, a: pc.light.a * 0.7 * (0.85 + Math.sin(e.time * 3 + pc.x) * 0.15) });
    for (const q of e.projectiles) lights.push({ x: q.x, y: q.y - 14, r: q.kind === 'taco' ? 120 : 80, color: q.kind === 'enemy' ? '255,90,90' : '255,220,120', a: 0.35 });
    for (const q of e.enemies) if (!q.dead && q.treasure && visible(q.x, q.y)) lights.push({ x: q.x, y: q.y - 14, r: 150, color: '255,215,90', a: 0.4 });
    for (const q of e.enemies) if (!q.dead && q.role === 'boss' && q.aggro && visible(q.x, q.y)) lights.push({ x: q.x, y: q.y - 30, r: 260, color: '255,60,60', a: 0.16 + Math.sin(e.time * 5) * 0.04 });
    for (const w of e.waves) lights.push({ x: w.x, y: w.y, r: w.r * 0.9 + 40, color: '255,200,120', a: 0.18 });
    for (const l of lights) {
      this.ground(gg, l.x, l.y, gdpr);
      this.atmo.drawLights(gg, [l]);
    }
    this.ground(gg, cx, cy, gdpr);
    this.atmo.drawMotes(gg);
    this.fxLayer(gg, gdpr);

    // labels go on top so a reward is never hidden behind a tree
    const up = (rigTop: number) => rigTop * K + 6;
    for (const [q, r] of this.resources) {
      // labels belong to a tree or rock you can actually see, not one half off-screen
      if (q.dead || !visible(q.x, q.y) || Math.abs(q.x - cx) > (this.w / this.zoom) * 0.52 || Math.abs(q.y - cy) > (this.h / this.zoom) * 0.7) continue;
      this.label(g, q.x, q.y, dpr);
      const top = q.y - up(r.h) - 10;
      badge(g, q.x, top, q.reward);
      if (q.hurt > 0 && q.hp < q.maxHp) bar(g, q.x, top + 15, 44, q.hp / q.maxHp, '#ffd23f');
    }
    for (const q of e.enemies) {
      if (q.dead || !visible(q.x, q.y)) continue;
      this.label(g, q.x, q.y, dpr);
      this.enemyLabel(q, up((this.enemies.get(q)?.rig.top ?? 52) * (q.role === 'boss' ? 1 : 1.15)));
    }
    if (e.phase === 'play') {
      this.label(g, p.x, p.y, dpr);
      const frac = Math.max(0, Math.min(1, p.hp / e.stats.maxHp));
      bar(g, p.x, p.y - up(this.hero.top * HERO_SCALE) - 6, 54, frac, frac < 0.3 ? '#ff5d5d' : '#4ade80');
    }
    // cooldown rings where trees / rocks are growing back
    for (const q of e.resources) {
      // the countdown only shows when the hero is close, so stumps don't read as trees
      const near = Math.hypot(q.x - p.x, q.y - p.y);
      if (!q.dead || near > 260 || !visible(q.x, q.y)) continue;
      this.label(g, q.x, q.y, dpr);
      const fade = Math.min(1, (260 - near) / 90);
      g.globalAlpha = fade;
      const total = RESPAWN[q.type];
      const frac = Math.max(0, Math.min(1, 1 - q.dead / total));
      const cy2 = q.y - (q.type === 'tree' ? 30 : 20) * K - 8;
      const R = 12;
      g.globalAlpha = fade * (0.22 + Math.sin(e.time * 4 + q.x) * 0.08);
      oval(g, q.x, cy2, R + 4, R + 4, q.type === 'tree' ? '#7ee081' : '#c3cad8', 0);
      g.globalAlpha = fade;
      oval(g, q.x, cy2, R, R, 'rgba(30,18,40,0.82)', 2);
      g.lineCap = 'round';
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.arc(q.x, cy2, R - 3.5, 0, TAU);
      g.stroke();
      g.strokeStyle = q.type === 'tree' ? '#62e06b' : '#ffd23f';
      g.beginPath();
      g.arc(q.x, cy2, R - 3.5, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
      g.stroke();
      outlined(g, `${Math.ceil(q.dead)}`, q.x, cy2 + 0.5, 11, '#fff');
      g.globalAlpha = 1;
    }
    for (const f of e.floaters) {
      this.label(g, f.x, f.y, dpr);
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

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.atmo.drawScreen(g, this.w, this.h, e.time);
    for (const q of e.enemies) {
      if (!q.treasure || q.dead) continue;
      const sp = this.P(q.x, 20, q.y);
      const sx = sp.x;
      const sy = sp.y;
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
    // gate captions
    for (const gate of GATES) {
      if (gate.index < e.bossesDown) continue;
      const mx = gate.x + gate.w / 2;
      const my = gate.y + gate.h / 2;
      if (!visible(mx, my)) continue;
      const sp = this.P(mx, 0, my);
      outlined(g, `Beat ${AREAS[gate.index].boss.name}`, sp.x, sp.y + 22, 15, '#fff');
    }
  }

  // ------------------------------------------------------------ lighting
  private updateLights(dt: number, area: number, cx: number, cy: number) {
    const target = AREA_LIGHT[area];
    const k = 1 - Math.exp(-2 * dt);
    const m = this.lightMix;
    m.sunI += (target.sunI - m.sunI) * k;
    m.hemiI += (target.hemiI - m.hemiI) * k;
    m.skyC.lerp(new THREE.Color(target.sky), k);
    m.groundC.lerp(new THREE.Color(target.ground), k);
    m.sunC.lerp(new THREE.Color(target.sun), k);
    this.hemi.color.copy(m.skyC);
    this.hemi.groundColor.copy(m.groundC);
    this.hemi.intensity = m.hemiI;
    this.sun.color.copy(m.sunC);
    this.sun.intensity = m.sunI;
    // the sun sits to the upper left, so shadows fall toward the lower right
    // snap to a coarse grid so shadow edges don't shimmer while the camera glides
    const sx = Math.round(cx / 48) * 48;
    const sy = Math.round(cy / 48) * 48;
    this.sun.position.set(sx - 520, 900, sy - 420);
    this.sun.target.position.set(sx, 0, sy);
    this.sun.target.updateMatrixWorld();
  }

  // ------------------------------------------------------------ scene sync
  private syncScene(visible: (x: number, y: number) => boolean, _dt: number) {
    const e = this.engine;
    const p = e.player;
    const t = e.time;
    this.fogs.forEach((f, i) => (f.visible = i > e.bossesDown));
    for (const gt of this.gates) gt.closed.visible = gt.index >= e.bossesDown;
    for (const fn of this.ticks) fn(t);
    for (const pc of this.piecesNear) pc.obj.visible = visible(pc.x, pc.y);

    // hero
    const hr = this.hero;
    const alive = e.phase !== 'dead';
    hr.root.visible = alive && !(p.invuln > 0 && Math.floor(t * 14) % 2);
    this.grave.visible = !alive;
    this.grave.position.set(p.x, 0, p.y);
    hr.root.position.set(p.x, 0, p.y);
    hr.root.rotation.y = -this.yaw(hr, p.facing, _dt, 18);
    hr.root.scale.setScalar(HERO_SCALE);
    hr.setWeapon(e.weapon);
    const wd = WEAPONS[e.weapon];
    hr.update(t, {
      walk: p.walk, moving: p.moving, swing: p.swing > 0 ? 1 - p.swing / p.swingDur : -1, windup: 0,
      weaponArc: wd.arc, ranged: wd.kind !== 'melee',
    } as Parameters<typeof hr.update>[1]);
    setFlash(hr.mats, p.flash > 0);

    // enemies
    const live = new Set<Enemy>();
    for (const q of e.enemies) {
      if (q.dead) continue;
      live.add(q);
      let ent = this.enemies.get(q);
      const key = `${q.role}${q.area}${q.ranged}${q.treasure ? 'T' : ''}`;
      if (!ent || ent.key !== key) {
        if (ent) this.scene.remove(ent.rig.root);
        const a = AREAS[q.area];
        const rig = q.role === 'boss'
          ? buildBoss(q.area)
          : buildGoblin({ skin: a.warrior.skin, cloth: a.warrior.cloth, ranged: q.ranged, special: q.role === 'special', treasure: !!q.treasure });
        this.scene.add(rig.root);
        ent = { rig, key, flash: false };
        this.enemies.set(q, ent);
      }
      const r = ent.rig;
      r.root.visible = visible(q.x, q.y);
      if (!r.root.visible) continue;
      r.root.position.set(q.x, 0, q.y);
      r.root.rotation.y = -this.yaw(q, q.facing, _dt, 12);
      const base = q.role === 'boss' ? 1 : q.treasure ? 1.35 : 1.15;
      const grow = q.grow < 1 ? Math.max(0.05, q.grow) : 1;
      const s2 = q.squash > 0 ? q.squash * q.squash : 0;
      r.root.scale.set(base * grow * (1 + 0.3 * s2), base * grow * (1 - 0.26 * s2), base * grow * (1 + 0.3 * s2));
      r.update(t, { walk: q.walk, moving: q.aggro || Math.abs(q.kx) + Math.abs(q.ky) > 5 || q.wanderT > 0, swing: -1, windup: q.windup });
      const f = q.flash > 0;
      if (f !== ent.flash) {
        ent.flash = f;
        setFlash(r.mats, f);
      }
    }
    for (const [q, ent] of this.enemies) {
      if (live.has(q)) continue;
      this.scene.remove(ent.rig.root);
      this.enemies.delete(q);
    }

    // trees and rocks
    for (const q of e.resources) {
      let r = this.resources.get(q);
      if (!r) {
        const seed = q.x * 7 + q.y * 13;
        let tree: THREE.Group;
        let sway: THREE.Object3D;
        let h = 40;
        if (q.type === 'tree') {
          const m = buildTree(q.area, seed);
          tree = m.root;
          sway = m.sway;
          h = m.height;
        } else {
          tree = buildRock(q.area, seed);
          sway = tree;
          h = 44;
        }
        const stump = buildStump(q.type === 'tree', q.area);
        tree.position.set(q.x, 0, q.y);
        stump.position.set(q.x, 0, q.y);
        this.scene.add(tree, stump);
        r = { tree, stump, sway, h };
        this.resources.set(q, r);
      }
      const near = visible(q.x, q.y);
      r.tree.visible = near && !q.dead;
      r.stump.visible = near && q.dead > 0;
      if (!near || q.dead) continue;
      const pop = q.grow < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - q.grow, 3)) : 1;
      r.tree.scale.setScalar(pop);
      const wob = q.shake > 0 ? Math.sin(q.shake * 70) * q.shake * 0.4 : 0;
      if (q.type === 'tree') {
        r.tree.rotation.z = wob * 0.35;
        r.sway.rotation.z = Math.sin(t * 1.3 + q.x) * 0.018;
        r.sway.rotation.x = Math.cos(t * 1.1 + q.y) * 0.014;
      } else r.tree.rotation.z = wob * 0.25;
    }

    // projectiles
    const seen = new Set<Projectile>();
    for (const q of e.projectiles) {
      seen.add(q);
      let m = this.shots.get(q);
      if (!m) {
        m = buildProjectile(q.kind, q.color, q.r);
        this.scene.add(m);
        this.shots.set(q, m);
      }
      m.position.set(q.x, 22, q.y);
      m.rotation.y = q.kind === 'banana' ? -q.age * 18 : q.kind === 'plunger' ? -Math.atan2(q.vy, q.vx) : q.kind === 'enemy' ? 0 : -q.age * 12;
    }
    for (const [q, m] of this.shots) {
      if (seen.has(q)) continue;
      this.scene.remove(m);
      this.shots.delete(q);
    }
  }

  /** Slash arcs, impact stars, shock rings, reward gems and the hero's pickup glow. */
  private fxLayer(g: G, dpr: number) {
    const e = this.engine;
    const p = e.player;
    g.lineCap = 'round';
    for (const f of e.fx) {
      this.label(g, f.x, f.y, dpr);
      const t = 1 - f.life / f.max; // 0 → 1
      if (f.type === 'ring') {
        g.globalAlpha = (1 - t) * 0.9;
        g.beginPath();
        g.ellipse(f.x, f.y, f.r * (0.2 + 0.8 * (1 - Math.pow(1 - t, 3))), f.r * 0.7 * (0.2 + 0.8 * (1 - Math.pow(1 - t, 3))), 0, 0, TAU);
        g.lineWidth = 7 * (1 - t) + 1.5;
        g.strokeStyle = f.color;
        g.stroke();
      } else if (f.type === 'star') {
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
      } else if (f.type === 'slash') {
        const arc = Math.min(f.arc, TAU - 0.01);
        const full = f.arc >= TAU - 0.01;
        const a0 = full ? f.a - Math.PI + t * TAU : f.a - arc / 2 + arc * t * 0.35;
        const a1 = full ? a0 + Math.PI * 1.3 : a0 + arc * (0.55 + 0.45 * Math.min(1, t * 3));
        for (const [w, al, rr] of [[16, 0.35, 0.86], [7, 0.9, 0.92], [2.5, 1, 0.95]] as const) {
          g.globalAlpha = al * (1 - t);
          g.beginPath();
          g.ellipse(f.x, f.y, f.r * rr, f.r * rr * 0.74, 0, a0, a1);
          g.lineWidth = w * (1 - t * 0.6);
          g.strokeStyle = w < 3 ? '#ffffff' : f.color;
          g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
    for (const o of e.orbs) {
      if (o.age < o.delay) continue;
      this.label(g, o.x, o.y, dpr);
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
    if (e.pulse > 0 && e.phase === 'play') {
      this.label(g, p.x, p.y, dpr);
      const r = 70 + (1 - e.pulse) * 40;
      const gr = g.createRadialGradient(p.x, p.y - 14, 0, p.x, p.y - 14, r);
      gr.addColorStop(0, `rgba(255,240,170,${0.45 * e.pulse})`);
      gr.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = gr;
      g.fillRect(p.x - r, p.y - 14 - r, r * 2, r * 2);
    }
  }

  private enemyLabel(q: Enemy, u: number) {
    const { g } = this;
    const a = AREAS[q.area];
    const hpFrac = q.hp / q.maxHp;
    const top = q.y - u;
    if (q.treasure) {
      outlined(g, '💰 TREASURE GOBLIN', q.x, top - 34, 14, '#ffe27a');
      bar(g, q.x, top - 18, 56, Math.max(0, (q.ttl ?? 0) / 18), '#ffd23f');
      if (q.reward) badge(g, q.x, top - 48, q.reward);
    } else if (q.role === 'warrior') {
      if (q.reward) badge(g, q.x, top - 18, q.reward);
      bar(g, q.x, top - 4, 42, hpFrac, '#ff5d5d');
    } else if (q.role === 'special') {
      const y = top - 12;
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
      outlined(g, a.boss.name, q.x, top - 28, 19, '#ff8a8a');
      bar(g, q.x, top - 14, 110, hpFrac, '#ff3d5a');
    }
    if (q.windup > 0 && q.role !== 'boss') outlined(g, '‼', q.x + 28, top + 8, 22, '#ffdd00');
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
    for (const z of HEAL_ZONES) if (z.area <= e.bossesDown) { dot(z.x, z.y, 62, '#fff'); dot(z.x, z.y, 44, '#35d07f'); }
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
