/** 3D versions of the scenery pieces in landmarks.ts, plus the arena walls and gates. */
import * as THREE from 'three';
import { AREAS } from './config';
import { GEO, collectMats, darken, lighten, mat, part } from './models';
import type { Piece, Theme } from './landmarks';
import { GATES, WALLS, areaAt } from './world';
import { mulberry } from './world-rng';

const TAU = Math.PI * 2;
const { SPH, BOX, CYL, CONE, ICO, ICO0, OCT, TORUS } = GEO;

function brickTexture(th: Theme, rx: number, ry: number) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = darken(th.stone, 0.45);
  g.fillRect(0, 0, 128, 64);
  const rnd = mulberry(5);
  for (let r = 0; r < 4; r++) {
    let x = r % 2 ? -16 : 0;
    while (x < 128) {
      const w = 28 + rnd() * 8;
      const t = rnd();
      g.fillStyle = t < 0.3 ? th.floor : t < 0.7 ? th.stone : th.top;
      g.fillRect(x + 1.5, r * 16 + 1.5, w - 3, 13);
      x += w;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rockAt(parent: THREE.Object3D, colors: [string, string], style: string, x: number, z: number, r: number, seed: number) {
  const rnd = mulberry(seed);
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.82 + rnd() * 0.3;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.9, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const m = new THREE.Mesh(geo, mat(colors[0]));
  m.scale.set(r, r * 0.8, r * 0.9);
  m.position.y = r * 0.45;
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  const top = new THREE.Mesh(geo, mat(colors[1]));
  top.scale.set(r * 0.6, r * 0.36, r * 0.55);
  top.position.set(-r * 0.1, r * 0.85, -r * 0.05);
  top.castShadow = true;
  g.add(top);
  if (style === 'snow') part(g, ICO0, '#f4fbff', [-r * 0.06, r * 1.0, -r * 0.05], [r * 0.5, r * 0.22, r * 0.45], { noCast: true });
  if (style === 'moss') part(g, ICO0, '#5fae4a', [r * 0.12, r * 0.98, r * 0.1], [r * 0.36, r * 0.17, r * 0.34], { noCast: true });
  if (style === 'lava') for (let i = 0; i < 3; i++) part(g, BOX, '#ff7a2f', [(rnd() - 0.5) * r, r * (0.3 + rnd() * 0.4), r * 0.82 * (rnd() > 0.5 ? 1 : -1)], [r * 0.08, r * 0.4, r * 0.08], { emissive: '#ff5a1f', ei: 1.2, noCast: true, rot: [0, 0, rnd() * 3] });
  parent.add(g);
}

export interface SceneryObj {
  obj: THREE.Object3D;
  tick?: (t: number) => void;
}

export function buildPiece(p: Piece): SceneryObj | null {
  const tag = p.tag;
  if (!tag) return null;
  const root = new THREE.Group();
  root.position.set(p.x, 0, p.y);
  let tick: ((t: number) => void) | undefined;

  switch (tag.k) {
    case 'wall': {
      const { w, h, height, th, seed } = tag as unknown as { w: number; h: number; height: number; th: Theme; seed: number };
      root.position.set(p.x + w / 2, 0, p.y - h + h / 2);
      const rnd = mulberry(seed);
      const long = w >= h;
      const T = Math.max(h, 22);
      const H = height * 1.45;
      const faces = [
        mat('#fff', { map: brickTexture(th, h / 34, H / 24) }),
        mat('#fff', { map: brickTexture(th, h / 34, H / 24) }),
        mat(th.top),
        mat(darken(th.stone, 0.4)),
        mat('#fff', { map: brickTexture(th, w / 34, H / 24) }),
        mat('#fff', { map: brickTexture(th, w / 34, H / 24) }),
      ];
      const body = new THREE.Mesh(BOX, faces);
      body.scale.set(w, H * 0.7, Math.max(h, 18));
      body.position.y = H * 0.35;
      body.castShadow = body.receiveShadow = true;
      root.add(body);
      // jagged top: a few broken columns of different heights
      const n = Math.max(2, Math.round((long ? w : h) / 16));
      for (let i = 0; i < n; i++) {
        const ch = rnd() * H * 0.34;
        if (ch < 4) continue;
        const along = ((i + 0.5) / n - 0.5) * (long ? w : h);
        part(root, BOX, rnd() < 0.5 ? th.stone : th.top, long ? [along, H * 0.7 + ch / 2, 0] : [0, H * 0.7 + ch / 2, along], long ? [(w / n) * 0.9, ch, Math.max(h, 18) * 0.92] : [Math.max(h, 18) * 0.92, ch, (h / n) * 0.9]);
      }
      // moss on top
      part(root, BOX, th.moss, [0, H * 0.7 + 0.8, 0], [w * 0.5, 1.6, Math.max(h, 18) * 0.5], { noCast: true });
      void T;
      break;
    }
    case 'pillar': {
      const { r, H, th, broken, seed } = tag as unknown as { r: number; H: number; th: Theme; broken: boolean; seed: number };
      const rnd = mulberry(seed);
      const Hh = H * 1.35;
      part(root, BOX, th.top, [0, 5, 0], [r * 3, 10, r * 3]);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, Hh, 12), mat(th.stone));
      shaft.position.y = 10 + Hh / 2;
      shaft.castShadow = true;
      root.add(shaft);
      for (let i = 1; i < 4; i++) part(root, CYL, darken(th.stone, 0.35), [0, 10 + (Hh * i) / 4, 0], [r * 0.95, 1.6, r * 0.95], { noCast: true });
      if (!broken) part(root, BOX, th.top, [0, 10 + Hh + 5, 0], [r * 2.9, 10, r * 2.9]);
      else {
        for (let i = 0; i < 5; i++) part(root, CONE, th.stone, [Math.cos(i * 1.26) * r * 0.55, 10 + Hh + 3, Math.sin(i * 1.26) * r * 0.55], [r * 0.4, 10 + rnd() * 14, r * 0.4]);
        part(root, ICO0, th.top, [r * 1.8, 6, r * 1.3], r * 0.9);
        part(root, ICO0, th.stone, [-r * 1.4, 5, r * 2], r * 0.7);
      }
      part(root, SPH, th.moss, [r * 0.4, 12, r * 0.4], [r * 0.9, 4, r * 0.9], { noCast: true });
      break;
    }
    case 'boulders': {
      const { rocks, colors, style } = tag as unknown as { rocks: { dx: number; dy: number; r: number; seed: number }[]; colors: [string, string]; style: string };
      root.position.set(p.x, 0, p.y - 14);
      for (const r of rocks) rockAt(root, colors, style, r.dx, r.dy, r.r * 1.15, r.seed);
      break;
    }
    case 'spring': {
      const { R, rune } = tag as unknown as { R: number; rune: string };
      root.position.set(p.x, 0, p.y);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 38, 1.8, 6, 40), new THREE.MeshBasicMaterial({ color: rune, transparent: true, opacity: 0.8 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3;
      root.add(ring);
      const water = new THREE.Mesh(new THREE.CircleGeometry(R - 28, 32), new THREE.MeshStandardMaterial({ color: rune, emissive: rune, emissiveIntensity: 0.6, transparent: true, opacity: 0.45, roughness: 0.2 }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 2.2;
      root.add(water);
      tick = (t) => {
        ring.rotation.z = t * 0.4;
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(t * 2) * 0.2;
        water.material.opacity = 0.4 + Math.sin(t * 1.7) * 0.08;
      };
      break;
    }
    case 'springcore': {
      const { stone, rune } = tag as unknown as { stone: string; rune: string };
      root.position.set(p.x, 0, p.y - 6);
      part(root, CYL, stone, [0, 5, 0], [16, 10, 16]);
      part(root, CONE, lighten(stone, 0.15), [0, 22, 0], [10, 38, 10]);
      const gem = new THREE.Group();
      gem.position.y = 56;
      root.add(gem);
      part(gem, OCT, rune, [0, 0, 0], [8, 13, 8], { emissive: rune, ei: 1.4, noCast: true });
      part(gem, OCT, '#ffffff', [0, 0, 0], [3.4, 6, 3.4], { emissive: '#ffffff', ei: 1.5, noCast: true });
      tick = (t) => {
        gem.rotation.y = t * 1.6;
        gem.position.y = 56 + Math.sin(t * 2) * 3;
      };
      break;
    }
    case 'palm': {
      const { lean } = tag as unknown as { lean: number };
      let px = 0;
      let py = 0;
      for (let i = 0; i < 6; i++) {
        const len = 18;
        const ang = lean * 0.12 * (i + 1) * 0.5;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(4.2 - i * 0.3, 4.8 - i * 0.3, len, 7), mat(i % 2 ? '#a8703d' : '#946032'));
        c.position.set(px + Math.sin(ang) * len * 0.5, py + len * 0.5, 0);
        c.rotation.z = -ang;
        c.castShadow = true;
        root.add(c);
        px += Math.sin(ang) * len;
        py += Math.cos(ang) * len;
      }
      const crown = new THREE.Group();
      crown.position.set(px, py, 0);
      root.add(crown);
      for (let i = 0; i < 8; i++) {
        const f = new THREE.Group();
        f.rotation.y = (i / 8) * TAU;
        const leaf = new THREE.Mesh(CONE, mat(i % 2 ? '#3e9b6b' : '#58bb86'));
        leaf.scale.set(5, 44, 1.6);
        leaf.rotation.z = -Math.PI / 2 - 0.5;
        leaf.position.set(20, -2, 0);
        leaf.castShadow = true;
        f.add(leaf);
        crown.add(f);
      }
      for (const z of [-3, 3]) part(crown, SPH, '#6b4a2e', [2, -4, z], 3.4);
      tick = (t) => (crown.rotation.y = Math.sin(t * 1.2 + p.x) * 0.06);
      break;
    }
    case 'pyramid': {
      const { s } = tag as unknown as { s: number };
      const base = 125 * s;
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(base * 1.414, base * 1.5, 4), mat('#e3bd6c'));
      pyr.rotation.y = Math.PI / 4;
      pyr.position.y = base * 0.75;
      pyr.castShadow = pyr.receiveShadow = true;
      root.add(pyr);
      for (let i = 1; i < 6; i++) {
        const k = 1 - i / 6;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(base * 1.414 * k * 0.98, base * 1.414 * k * 1.02, 3, 4), mat('#c99f58'));
        m.rotation.y = Math.PI / 4;
        m.position.y = base * 1.5 * (i / 6);
        root.add(m);
      }
      part(root, BOX, '#3a2a1a', [0, 16 * s, base * 0.52], [26 * s, 34 * s, 8], { noCast: true });
      part(root, BOX, '#f6d98f', [0, 80 * s, 0], [1, 1, 1], { noCast: true });
      break;
    }
    case 'igloo': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(62, 16, 10, 0, TAU, 0, Math.PI / 2), mat('#eaf6ff'));
      dome.scale.y = 0.85;
      dome.castShadow = dome.receiveShadow = true;
      root.add(dome);
      for (let i = 1; i < 4; i++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(62 * Math.cos((i / 4) * 1.2), 0.9, 4, 24), mat('#b9d6ea'));
        r.rotation.x = Math.PI / 2;
        r.position.y = 62 * 0.85 * Math.sin((i / 4) * 1.2);
        root.add(r);
      }
      const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 40, 12, 1, false, 0, Math.PI), mat('#dcecf8'));
      tunnel.rotation.set(0, 0, Math.PI / 2);
      tunnel.rotation.order = 'ZYX';
      tunnel.rotation.x = Math.PI / 2;
      tunnel.position.set(0, 0, 56);
      tunnel.castShadow = true;
      root.add(tunnel);
      part(root, CYL, '#1d2c46', [0, 10, 76], [14, 1, 14], { rot: [Math.PI / 2, 0, 0], noCast: true });
      break;
    }
    case 'snowman': {
      part(root, SPH, '#ffffff', [0, 14, 0], 15);
      part(root, SPH, '#ffffff', [0, 36, 0], 11.5);
      part(root, SPH, '#ffffff', [0, 54, 0], 9);
      part(root, CONE, '#ff8a2f', [10, 54, 0], [2, 9, 2], { rot: [0, 0, -Math.PI / 2] });
      for (const z of [-3, 3]) part(root, SPH, '#111', [7, 57, z], 1.2, { noCast: true });
      part(root, CYL, '#e0567a', [0, 45, 0], [9.6, 4, 9.6], { noCast: true });
      part(root, CYL, '#2b1d2e', [0, 64, 0], [7, 8, 7]);
      part(root, CYL, '#2b1d2e', [0, 60, 0], [11, 1.4, 11]);
      for (const z of [-1, 1]) part(root, CYL, '#6b4a2e', [0, 38, z * 17], [1, 22, 1], { rot: [z * 0.2, 0, z * 1.1] });
      break;
    }
    case 'crystal': {
      const { h, color } = tag as unknown as { h: number; color: [string, string] };
      const H = h * 1.2;
      const o = { emissive: color[0], ei: 0.55, opacity: 0.92, rough: 0.15 };
      part(root, OCT, color[0], [0, H * 0.5, 0], [16, H * 0.55, 16], o);
      part(root, OCT, color[1], [13, H * 0.3, 6], [10, H * 0.34, 10], { ...o, rot: [0, 0, -0.35] });
      part(root, OCT, color[1], [-12, H * 0.26, -4], [9, H * 0.3, 9], { ...o, rot: [0, 0, 0.4] });
      part(root, ICO0, '#8b93a8', [0, 3, 0], [22, 6, 18], { noCast: true });
      tick = (t) => (root.children[0].scale.y = (H * 0.55) * (1 + Math.sin(t * 2 + p.x) * 0.03));
      break;
    }
    case 'spire': {
      const { h } = tag as unknown as { h: number };
      const H = h * 1.5;
      part(root, CONE, '#3a2d42', [0, H * 0.5, 0], [22, H, 22]);
      part(root, CONE, '#4a3a52', [14, H * 0.28, 4], [12, H * 0.56, 12]);
      for (let i = 0; i < 3; i++) part(root, BOX, '#ff7a2f', [Math.cos(i * 2.1) * 8, H * (0.2 + i * 0.18), Math.sin(i * 2.1) * 8 + 8], [2.4, H * 0.2, 2.4], { emissive: '#ff5a1f', ei: 1.5, noCast: true, rot: [0, 0, 0.3] });
      break;
    }
    default:
      return null;
  }
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = true;
  });
  collectMats(root);
  return { obj: root, tick };
}

// ---------------------------------------------------------------- arena walls and gates
export function buildWalls(): THREE.Group {
  const g = new THREE.Group();
  const H = 74;
  for (const r of WALLS) {
    const a = AREAS[areaAt(r.x + r.w / 2 - 1, r.y + r.h / 2 - 1)];
    const grp = new THREE.Group();
    grp.position.set(r.x + r.w / 2, 0, r.y + r.h / 2);
    const horiz = r.w > r.h;
    const body = new THREE.Mesh(BOX, mat(a.wall));
    body.scale.set(r.w, H, r.h);
    body.position.y = H / 2;
    body.castShadow = body.receiveShadow = true;
    grp.add(body);
    // capstones along the top
    const n = Math.ceil(Math.max(r.w, r.h) / 40);
    for (let k = 0; k < n; k++) {
      const along = ((k + 0.5) / n - 0.5) * Math.max(r.w, r.h);
      const sz = Math.max(r.w, r.h) / n - 6;
      part(grp, BOX, a.wallTop, horiz ? [along, H + 6, 0] : [0, H + 6, along], horiz ? [sz, 12, r.h * 0.86] : [r.w * 0.86, 12, sz]);
      part(grp, BOX, darken(a.wall, 0.25), horiz ? [along, H * 0.5, r.h / 2 + 0.5] : [r.w / 2 + 0.5, H * 0.5, along], horiz ? [sz * 0.7, H * 0.55, 1] : [1, H * 0.55, sz * 0.7], { noCast: true });
    }
    g.add(grp);
  }
  return g;
}

export interface GateRig {
  group: THREE.Group;
  index: number;
  closed: THREE.Group;
}
export function buildGates(): GateRig[] {
  return GATES.map((gate) => {
    const group = new THREE.Group();
    group.position.set(gate.x + gate.w / 2, 0, gate.y + gate.h / 2);
    const horiz = gate.w > gate.h;
    const closed = new THREE.Group();
    group.add(closed);
    const bars = 9;
    for (let k = 0; k < bars; k++) {
      const along = ((k + 0.5) / bars - 0.5) * (horiz ? gate.w : gate.h);
      part(closed, CYL, '#3d2c45', horiz ? [along, 44, 0] : [0, 44, along], [5, 88, 5]);
      part(closed, CONE, '#c9cfdd', horiz ? [along, 92, 0] : [0, 92, along], [5.4, 12, 5.4]);
    }
    part(closed, BOX, '#3d2c45', [0, 74, 0], horiz ? [gate.w, 8, 10] : [10, 8, gate.h]);
    part(closed, BOX, '#3d2c45', [0, 22, 0], horiz ? [gate.w, 8, 10] : [10, 8, gate.h]);
    const lock = new THREE.Group();
    lock.position.y = 52;
    closed.add(lock);
    part(lock, BOX, '#ffd23f', [0, 0, 0], [26, 22, 12], { metal: 0.6, rough: 0.3 });
    part(lock, TORUS, '#c9cfdd', [0, 14, 0], 9, { metal: 0.7, rough: 0.3 });
    return { group, index: gate.index, closed };
  });
}
export { ICO, SPH };
