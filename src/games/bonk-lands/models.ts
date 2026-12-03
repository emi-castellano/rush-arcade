/** Procedural low-poly 3D models: heroes, goblins, bosses, weapons, trees and rocks. No external assets. */
import * as THREE from 'three';
import { AREAS, WEAPONS, type WeaponId } from './config';
import { mulberry } from './world-rng';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- shared geometry & materials
const SPH = new THREE.SphereGeometry(1, 12, 9);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const ICO = new THREE.IcosahedronGeometry(1, 1);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const OCT = new THREE.OctahedronGeometry(1, 0);
const TORUS = new THREE.TorusGeometry(1, 0.28, 6, 14);

export const GEO = { SPH, BOX, CYL, CONE, ICO, ICO0, OCT, TORUS };

export function mat(color: string | number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.78, metalness: 0, ...o });
}

type V3 = [number, number, number];
interface PartOpts {
  rot?: V3;
  emissive?: string | number;
  ei?: number;
  noCast?: boolean;
  opacity?: number;
  rough?: number;
  metal?: number;
}

/** Add a mesh of a shared unit geometry, scaled to `s`. */
export function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string | number, p: V3, s: V3 | number, o: PartOpts = {}) {
  const m = mat(color, {
    ...(o.emissive !== undefined ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.ei ?? 1 } : {}),
    ...(o.opacity !== undefined ? { transparent: true, opacity: o.opacity } : {}),
    ...(o.rough !== undefined ? { roughness: o.rough } : {}),
    ...(o.metal !== undefined ? { metalness: o.metal } : {}),
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(p[0], p[1], p[2]);
  if (typeof s === 'number') mesh.scale.setScalar(s);
  else mesh.scale.set(s[0], s[1], s[2]);
  if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  mesh.castShadow = !o.noCast;
  parent.add(mesh);
  return mesh;
}
const sph = (p: THREE.Object3D, c: string | number, pos: V3, s: V3 | number, o?: PartOpts) => part(p, SPH, c, pos, s, o);
const box = (p: THREE.Object3D, c: string | number, pos: V3, s: V3 | number, o?: PartOpts) => part(p, BOX, c, pos, s, o);
const cyl = (p: THREE.Object3D, c: string | number, pos: V3, s: V3 | number, o?: PartOpts) => part(p, CYL, c, pos, s, o);
const cone = (p: THREE.Object3D, c: string | number, pos: V3, s: V3 | number, o?: PartOpts) => part(p, CONE, c, pos, s, o);

const lighten = (c: string, t: number) => `#${new THREE.Color(c).lerp(new THREE.Color('#ffffff'), t).getHexString()}`;
const darken = (c: string, t: number) => `#${new THREE.Color(c).lerp(new THREE.Color('#1a0f26'), t).getHexString()}`;

// ---------------------------------------------------------------- hit flash
export function collectMats(root: THREE.Object3D) {
  const mats: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && m.emissive) {
      m.userData.e0 = m.emissive.clone();
      m.userData.i0 = m.emissiveIntensity;
      mats.push(m);
    }
  });
  return mats;
}
export function setFlash(mats: THREE.MeshStandardMaterial[], on: boolean) {
  for (const m of mats) {
    if (on) {
      m.emissive.setRGB(0.85, 0.85, 0.85);
      m.emissiveIntensity = 1;
    } else {
      m.emissive.copy(m.userData.e0);
      m.emissiveIntensity = m.userData.i0;
    }
  }
}

export interface Pose {
  walk: number;
  moving: boolean;
  swing: number; // -1 = idle, 0..1 = progress through the swing
  windup: number;
}

/** Eases a 0/1 flag over a few frames so animation never pops. */
function smoother(rate = 12) {
  let v = 0;
  let last = 0;
  return (t: number, on: boolean) => {
    const dt = Math.max(0, Math.min(0.1, t - last));
    last = t;
    v += ((on ? 1 : 0) - v) * Math.min(1, dt * rate);
    return v;
  };
}

export interface Rig {
  root: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  update(t: number, p: Pose): void;
  /** Ground height the shadow/label sit at, plus the height of the head for labels. */
  top: number;
}

// ---------------------------------------------------------------- weapons
/** Weapons point along +X from the hand. */
export function buildWeapon(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const col = WEAPONS[id].color;
  switch (id) {
    case 'chicken': {
      sph(g, '#ffd23f', [16, 0, 0], [11, 9, 8]);
      sph(g, '#ffd23f', [27, 6, 0], 6);
      cone(g, '#ff9a1f', [34, 5, 0], [2.4, 7, 2.4], { rot: [0, 0, -Math.PI / 2] });
      cone(g, '#e63946', [27, 12, 0], [2, 5, 2]);
      cone(g, '#ffd23f', [6, 3, 0], [3, 8, 3], { rot: [0, 0, Math.PI / 2] });
      break;
    }
    case 'pan': {
      cyl(g, '#3a3f4a', [16, 0, 0], [2.4, 30, 2.4], { rot: [0, 0, Math.PI / 2] });
      cyl(g, '#5c6270', [44, 0, 0], [16, 3.4, 16], { metal: 0.5, rough: 0.4 });
      cyl(g, '#2f333c', [44, 2, 0], [12, 1.6, 12]);
      break;
    }
    case 'baguette': {
      cyl(g, '#d99a4e', [34, 0, 0], [5.4, 72, 5.4], { rot: [0, 0, Math.PI / 2] });
      for (let i = 0; i < 5; i++) box(g, '#b5702a', [14 + i * 13, 4.6, 0], [4, 1.6, 6.4], { rot: [0, 0, 0.7] });
      sph(g, '#e8b46b', [70, 0, 0], [3.5, 5, 5]);
      break;
    }
    case 'banana': {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(15, 4.2, 6, 12, Math.PI * 1.05), mat('#ffe135'));
      arc.rotation.set(Math.PI / 2, 0, -0.5);
      arc.position.set(14, 0, 0);
      arc.castShadow = true;
      g.add(arc);
      sph(g, '#6b4a1e', [3, 0, -12], 2.4);
      break;
    }
    case 'trout': {
      sph(g, '#6fb7c9', [28, 0, 0], [30, 10, 6]);
      sph(g, '#e8f6fa', [28, -4, 0], [26, 5, 5.4]);
      cone(g, '#4f98ab', [-3, 0, 0], [10, 13, 2], { rot: [0, 0, Math.PI / 2] });
      cone(g, '#4f98ab', [26, 11, 0], [8, 7, 1.6]);
      sph(g, '#fff', [48, 3, 4], 3.2);
      sph(g, '#111', [49.5, 3, 4.6], 1.6);
      break;
    }
    case 'plunger': {
      cyl(g, '#8a5a3b', [14, 0, 0], [2.6, 34, 2.6], { rot: [0, 0, Math.PI / 2] });
      cone(g, col, [38, 0, 0], [12, 14, 12], { rot: [0, 0, -Math.PI / 2] });
      box(g, '#444', [2, 0, 0], [8, 6, 4]);
      break;
    }
    case 'hammer': {
      cyl(g, '#8a5a3b', [20, 0, 0], [3, 44, 3], { rot: [0, 0, Math.PI / 2] });
      cyl(g, col, [48, 0, 0], [12, 28, 12], { rot: [Math.PI / 2, 0, 0] });
      sph(g, '#fff', [48, 14, 0], 3.4);
      break;
    }
    case 'disco': {
      cyl(g, '#2a2a38', [6, 0, 0], [3.2, 14, 3.2], { rot: [0, 0, Math.PI / 2] });
      cyl(g, col, [40, 0, 0], [3.8, 62, 3.8], { rot: [0, 0, Math.PI / 2], emissive: col, ei: 1.1 });
      sph(g, '#ffffff', [70, 0, 0], 4, { emissive: '#ffffff', ei: 1 });
      break;
    }
    case 'taco': {
      cyl(g, '#f4a830', [22, 0, 0], [11, 46, 11], { rot: [0, 0, Math.PI / 2] });
      sph(g, '#6fbf4a', [47, 2, 0], 8);
      sph(g, '#e4574c', [49, 6, 3], 5);
      box(g, '#c9831b', [4, -6, 0], [10, 6, 8]);
      break;
    }
  }
  return g;
}

// ---------------------------------------------------------------- hero
export function buildHero(): Rig & { setWeapon(id: WeaponId): void; weaponId: WeaponId | null } {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = '#f5c59a';
  const mv = smoother();
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(0, 14, -6);
  legR.position.set(0, 14, 6);
  body.add(legL, legR);
  for (const l of [legL, legR]) {
    cyl(l, skin, [0, -6, 0], [3.8, 12, 3.8]);
    box(l, '#e63946', [3, -12, 0], [13, 6, 9]);
  }
  const torso = new THREE.Group();
  torso.position.y = 28;
  body.add(torso);
  sph(torso, '#fff4d6', [0, 0, 0], [12, 15, 12.5]);
  for (const [dy, dz] of [[4, 3], [-4, -5], [-6, 5], [7, -5], [0, -9]] as const) sph(torso, '#ff7aa8', [10.2 - Math.abs(dz) * 0.06, dy, dz], 1.9);
  box(torso, '#e63946', [0, -9, 0], [13, 3, 13.2]);
  // head
  const head = new THREE.Group();
  head.position.y = 25;
  torso.add(head);
  sph(head, skin, [0, 0, 0], [14, 14, 14]);
  for (const z of [-5.4, 5.4]) {
    sph(head, '#ffffff', [11, 3, z], 4.6);
    sph(head, '#111', [14.6, 3, z * 0.95], 2.2);
  }
  sph(head, '#f2a98a', [14, -2, 0], 3.6);
  for (const z of [-1, 1]) sph(head, '#5b3a22', [13, -6.5, z * 4.4], [3.4, 2.6, 6]);
  // propeller cap
  sph(head, '#3a8dde', [0, 9, 0], [14.5, 9, 14.5]);
  cyl(head, '#ffd23f', [0, 7, 0], [14.9, 2.6, 14.9], { noCast: true });
  cyl(head, '#444', [0, 19, 0], [1.2, 5, 1.2]);
  const prop = new THREE.Group();
  prop.position.y = 21.5;
  head.add(prop);
  box(prop, '#e63946', [0, 0, 0], [20, 0.9, 4]);
  box(prop, '#ffd23f', [0, 0.1, 0], [4, 0.9, 20]);
  // arms
  const armL = new THREE.Group();
  armL.position.set(0, 6, -13);
  torso.add(armL);
  cyl(armL, skin, [0, -5, 0], [3.6, 12, 3.6]);
  sph(armL, skin, [0, -11, 0], 4);
  const pivot = new THREE.Group();
  pivot.position.set(0, 5, 0);
  torso.add(pivot);
  const hand = new THREE.Group();
  hand.position.set(14, 0, 10);
  pivot.add(hand);
  cyl(pivot, skin, [7, 0, 8], [3.6, 14, 3.6], { rot: [0, 0, Math.PI / 2 + 0.3] });
  sph(hand, skin, [0, 0, 0], 4.4);
  const slot = new THREE.Group();
  hand.add(slot);

  const rig = {
    root,
    mats: [] as THREE.MeshStandardMaterial[],
    top: 74,
    weaponId: null as WeaponId | null,
    setWeapon(id: WeaponId) {
      if (rig.weaponId === id) return;
      rig.weaponId = id;
      while (slot.children.length) slot.remove(slot.children[0]);
      slot.add(buildWeapon(id));
      rig.mats = collectMats(root);
    },
    update(t: number, p: Pose & { weaponArc?: number; ranged?: boolean }) {
      const sw = Math.sin(p.walk * 11);
      const k = mv(t, p.moving);
      legL.rotation.z = sw * 0.7 * k;
      legR.rotation.z = -sw * 0.7 * k;
      body.position.y = Math.abs(sw) * 3 * k + Math.sin(t * 2.4) * 0.5;
      torso.rotation.x = Math.sin(p.walk * 11) * 0.05 * k;
      armL.rotation.z = -sw * 0.8 * k;
      prop.rotation.y = t * (10 + (p.moving ? 12 : 0));
      head.rotation.z = Math.sin(t * 2.4) * 0.03;
      // weapon: rests at the front-right, sweeps across the arc while swinging
      const arc = p.weaponArc ?? 2;
      if (p.swing >= 0) {
        const s = p.swing;
        const e = 1 - Math.pow(1 - Math.min(1, s * 1.15), 3);
        const a = arc >= TAU - 0.1 ? -1 + e * TAU : -arc / 2 + arc * e;
        pivot.rotation.y = -a;
        slot.rotation.z = 1.05 - 1.7 * Math.sin(Math.min(1, s * 1.2) * Math.PI * 0.8);
        hand.position.x = 14 + (p.ranged ? -4 * Math.sin(s * Math.PI) : 0);
      } else {
        pivot.rotation.y = -0.55 + Math.sin(t * 2.4) * 0.04;
        slot.rotation.z = 0.9 + Math.sin(p.walk * 11) * 0.1 * k;
        hand.position.x = 14;
      }
    },
  };
  rig.mats = collectMats(root);
  return rig;
}

// ---------------------------------------------------------------- goblins
export function buildGoblin(opts: { skin: string; cloth: string; ranged: boolean; special: boolean; treasure: boolean }): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = opts.treasure ? '#ffd23f' : opts.skin;
  const cloth = opts.treasure ? '#e0a21a' : opts.cloth;
  const rich: PartOpts = opts.treasure ? { metal: 0.7, rough: 0.3, emissive: '#7a5200', ei: 0.6 } : {};
  const mv = smoother();
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(0, 12, -5);
  legR.position.set(0, 12, 5);
  body.add(legL, legR);
  for (const l of [legL, legR]) {
    cyl(l, skin, [0, -6, 0], [3.2, 12, 3.2], rich);
    box(l, '#3b2a22', [2, -11, 0], [9, 4, 7]);
  }
  const torso = new THREE.Group();
  torso.position.y = 24;
  body.add(torso);
  if (opts.special) cone(torso, cloth, [0, -6, 0], [14, 30, 14]);
  else sph(torso, cloth, [0, 0, 0], [11, 13, 11], rich);
  if (!opts.special) box(torso, darken(cloth, 0.4), [0, -3, 0], [11.4, 3, 11.4]);
  if (opts.treasure) sph(torso, '#8a5a2b', [-10, 2, 0], [8, 9, 8]);
  const head = new THREE.Group();
  head.position.y = 19;
  torso.add(head);
  sph(head, skin, [0, 0, 0], [12.5, 11.5, 12], rich);
  for (const z of [-1, 1]) {
    cone(head, skin, [-1, 1, z * 13], [4, 12, 2.6], { rot: [z * 1.2, 0, 0.1 * z] });
    sph(head, '#ffe27a', [9, 2.5, z * 5], 3.6);
    sph(head, '#1a1020', [12, 2.5, z * 5], 1.8);
  }
  cone(head, darken(skin, 0.12), [12.5, -2, 0], [2.6, 7, 2.6], { rot: [0, 0, -Math.PI / 2] });
  box(head, '#f2f2e8', [10, -6, 0], [2, 2, 9]);
  for (const z of [-3, 3]) cone(head, '#f2f2e8', [10.5, -4.6, z], [1, 2.4, 1], { rot: [0, 0, Math.PI] });
  if (opts.special) {
    cone(head, '#6d28d9', [-2, 18, 0], [10, 20, 10], { rot: [0, 0, 0.18] });
    cyl(head, '#4c1d95', [0, 8, 0], [14, 1.8, 14]);
    sph(head, '#ffd23f', [-5, 27, 0], 2.6, { emissive: '#ffd23f', ei: 0.8 });
  } else {
    sph(head, '#8a909c', [0, 6, 0], [12.8, 7, 12.4], { metal: 0.4, rough: 0.45 });
    cone(head, '#c9cfdd', [0, 14, 0], [2, 6, 2]);
  }
  const arm = new THREE.Group();
  arm.position.set(0, 5, 11);
  torso.add(arm);
  cyl(arm, skin, [4, 0, 0], [2.8, 10, 2.8], { rot: [0, 0, Math.PI / 2 - 0.5], ...rich });
  const hand = new THREE.Group();
  hand.position.set(9, -2, 0);
  arm.add(hand);
  sph(hand, skin, [0, 0, 0], 3.6, rich);
  if (opts.special) {
    cyl(hand, '#8a5a3b', [0, 10, 0], [1.6, 38, 1.6]);
    sph(hand, '#ffd23f', [0, 31, 0], 5, { emissive: '#ffb02e', ei: 1 });
  } else if (opts.ranged) {
    sph(hand, '#9aa3b5', [4, 4, 0], 4.5);
  } else {
    cyl(hand, '#8a5a3b', [8, 2, 0], [2.4, 20, 2.4], { rot: [0, 0, Math.PI / 2 - 0.5] });
    sph(hand, '#6b4a2e', [17, 8, 0], [6, 5.5, 5.5]);
  }
  const armL = new THREE.Group();
  armL.position.set(0, 5, -11);
  torso.add(armL);
  cyl(armL, skin, [0, -4, 0], [2.8, 9, 2.8], rich);
  const rig: Rig = {
    root, mats: collectMats(root), top: opts.special ? 76 : 52,
    update(t, p) {
      const sw = Math.sin(p.walk * 11);
      const k = mv(t, p.moving);
      legL.rotation.z = sw * 0.8 * k;
      legR.rotation.z = -sw * 0.8 * k;
      body.position.y = Math.abs(sw) * 2.5 * k + Math.sin(t * 3 + root.id) * 0.6;
      armL.rotation.z = -sw * 0.9 * k;
      const wind = p.windup > 0 ? 1 : 0;
      arm.rotation.z = wind ? 1.3 + Math.sin(t * 30) * 0.12 : sw * 0.7 * k;
      head.rotation.y = Math.sin(t * 1.4 + root.id) * 0.15;
    },
  };
  return rig;
}

// ---------------------------------------------------------------- bosses
export function buildBoss(area: number): Rig {
  const b = AREAS[area].boss;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mv = smoother();
  const arms: THREE.Group[] = [];
  const legs: THREE.Group[] = [];
  const legPair = (c: string, shoe: string, x = 0, w = 15) => {
    for (const z of [-1, 1]) {
      const l = new THREE.Group();
      l.position.set(x, 28, z * w);
      body.add(l);
      cyl(l, c, [0, -12, 0], [11, 26, 11]);
      box(l, shoe, [5, -26, 0], [24, 9, 18]);
      legs.push(l);
    }
  };
  const armPair = (c: string, y: number, z: number, hand: string) => {
    for (const s of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(0, y, s * z);
      body.add(a);
      cyl(a, c, [4, -12, 0], [9, 28, 9], { rot: [0, 0, 0.18 * s * 0] });
      sph(a, hand, [6, -28, 0], 11);
      arms.push(a);
    }
  };
  let head: THREE.Group;
  let extra: ((t: number) => void) | null = null;

  if (area === 0) {
    // KING MOOBERT: a very cross cow king
    legPair('#f2e9e1', '#5a3b22', 0, 16);
    sph(body, '#f2e9e1', [0, 56, 0], [38, 40, 36]);
    sph(body, b.cloth, [4, 46, 0], [36, 30, 33]);
    box(body, '#ffd23f', [6, 40, 0], [34, 5, 34]);
    for (const [px, py, pz, r] of [[26, 66, 16, 7], [-10, 80, -20, 8], [20, 30, -26, 6]] as const) sph(body, '#2b1d2e', [px, py, pz], r);
    box(body, b.cloth, [-34, 62, 0], [6, 62, 66], { rot: [0, 0, 0.1] });
    armPair('#f2e9e1', 78, 38, '#f9a8c8');
    head = new THREE.Group();
    head.position.set(8, 100, 0);
    body.add(head);
    sph(head, '#f2e9e1', [0, 0, 0], [31, 29, 30]);
    sph(head, '#f9a8c8', [24, -8, 0], [17, 13, 19]);
    for (const z of [-1, 1]) {
      sph(head, '#7a3a54', [38, -6, z * 6], 3);
      sph(head, '#ffffff', [18, 8, z * 11], 7);
      sph(head, '#e11d48', [23, 8, z * 11], 3.4);
      cone(head, '#f4ead2', [-2, 22, z * 22], [6, 26, 6], { rot: [z * 0.9, 0, 0] });
      sph(head, '#d9c9b8', [-12, -2, z * 30], [6, 4, 10]);
      box(head, '#2b1d2e', [20, 16, z * 11], [3, 8, 14], { rot: [z * 0.2, 0, z * 0.9] });
    }
    cyl(head, '#ffd23f', [0, 24, 0], [18, 8, 18], { metal: 0.6, rough: 0.3 });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * TAU;
      cone(head, '#ffd23f', [Math.cos(ang) * 16, 33, Math.sin(ang) * 16], [4.4, 12, 4.4], { metal: 0.6, rough: 0.3 });
      sph(head, '#e11d48', [Math.cos(ang) * 17.5, 26, Math.sin(ang) * 17.5], 2.2);
    }
  } else if (area === 1) {
    // PHARAOH FLUFF: a golden cat pharaoh
    legPair(b.skin, '#7a4a1e', 0, 14);
    cone(body, '#f5ecd0', [0, 34, 0], [34, 30, 34]);
    sph(body, b.skin, [0, 62, 0], [32, 34, 30]);
    cyl(body, '#ffd23f', [0, 78, 0], [30, 5, 30], { metal: 0.7, rough: 0.3 });
    for (let i = 0; i < 7; i++) sph(body, i % 2 ? b.cloth : '#ffd23f', [26, 78 - 1, -22 + i * 7.3], 4, { metal: 0.6, rough: 0.3 });
    armPair(b.skin, 74, 33, '#f5ecd0');
    head = new THREE.Group();
    head.position.set(6, 100, 0);
    body.add(head);
    sph(head, b.skin, [0, 0, 0], [26, 24, 25]);
    for (const z of [-1, 1]) {
      cone(head, b.skin, [-6, 26, z * 15], [8, 18, 6], { rot: [z * 0.2, 0, z * 0.25] });
      sph(head, '#ffffff', [20, 4, z * 10], 6);
      sph(head, '#111', [24, 4, z * 10.5], 3);
      box(head, '#111', [22, 4, z * 14], [9, 2, 2], { noCast: true });
      // striped nemes headdress hanging either side of the face
      for (let i = 0; i < 5; i++) box(head, i % 2 ? '#ffd23f' : b.cloth, [-6, 4 - i * 6, z * 26], [18, 5.4, 6]);
    }
    sph(head, '#f9a8c8', [26, -4, 0], 3.4);
    box(head, b.cloth, [0, 22, 0], [30, 8, 24]);
    box(head, '#ffd23f', [0, 27, 0], [32, 3, 26], { metal: 0.6, rough: 0.3 });
    cone(head, '#2fb36b', [12, 28, 0], [4, 10, 4]);
    box(head, '#7a4a1e', [20, -18, 0], [6, 14, 7]);
    const staff = new THREE.Group();
    arms[1].add(staff);
    staff.position.set(8, -28, 0);
    cyl(staff, '#ffd23f', [0, 14, 0], [2.4, 70, 2.4], { metal: 0.6, rough: 0.3 });
    part(staff, TORUS, '#ffd23f', [0, 54, 0], 8, { metal: 0.6, rough: 0.3 });
  } else if (area === 2) {
    // YETI BETTY: a shaggy, bow-wearing yeti
    legPair(b.skin, '#cfe6f2', 0, 17);
    for (let i = 0; i < 9; i++) {
      const rnd = mulberry(i + 7);
      part(body, ICO, b.skin, [(rnd() - 0.5) * 30, 40 + rnd() * 50, (rnd() - 0.5) * 50], 24 + rnd() * 10);
    }
    sph(body, '#dff3ff', [10, 50, 0], [20, 26, 24]);
    armPair(b.skin, 84, 44, '#ffffff');
    for (const a of arms) for (const k of [-6, 0, 6]) cone(a, '#6fd3ff', [14, -36, k], [2.6, 12, 2.6], { rot: [0, 0, -Math.PI / 2.4] });
    head = new THREE.Group();
    head.position.set(12, 104, 0);
    body.add(head);
    part(head, ICO, b.skin, [0, 0, 0], 30);
    sph(head, '#bfe9ff', [20, -2, 0], [14, 20, 22]);
    for (const z of [-1, 1]) {
      sph(head, '#ffffff', [28, 6, z * 9], 5.4);
      sph(head, '#1d4ed8', [32, 6, z * 9], 2.8);
      box(head, '#2b1d2e', [30, 13, z * 9], [3, 3, 11], { rot: [z * 0.3, 0, 0] });
      cone(head, b.skin, [-4, 26, z * 18], [8, 14, 8], { rot: [z * 0.4, 0, 0] });
    }
    box(head, '#2b1d2e', [34, -9, 0], [3, 4, 16]);
    for (const z of [-5, 5]) cone(head, '#fff', [35, -13, z], [2.4, 8, 2.4], { rot: [0, 0, Math.PI] });
    // pink bow
    for (const z of [-1, 1]) cone(head, b.cloth, [4, 32, z * 11], [10, 18, 10], { rot: [z * 1.2, 0, 0] });
    sph(head, b.cloth, [4, 32, 0], 6);
  } else {
    // DRAGON DEREK
    legPair(b.skin, darken(b.skin, 0.4), 0, 16);
    sph(body, b.skin, [0, 58, 0], [40, 40, 34]);
    sph(body, '#ffd24a', [18, 52, 0], [24, 32, 26]);
    for (let i = 0; i < 6; i++) cone(body, b.cloth, [-16 + i * -4, 92 - i * 9 + 8, 0], [7, 18 - i, 7], { rot: [0, 0, 0.5] });
    // tail
    for (let i = 0; i < 5; i++) sph(body, b.skin, [-38 - i * 18, 24 - i * 2, 0], [16 - i * 2.4, 13 - i * 2, 13 - i * 2]);
    cone(body, b.cloth, [-130, 14, 0], [7, 16, 7], { rot: [0, 0, Math.PI / 2] });
    // wings
    for (const z of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(-12, 84, z * 26);
      body.add(w);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(-20, 64); shape.lineTo(-44, 26); shape.lineTo(-52, 56); shape.lineTo(-66, 12); shape.lineTo(-30, -8);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false });
      const m = new THREE.Mesh(geo, mat(darken(b.skin, 0.1), { side: THREE.DoubleSide }));
      m.rotation.y = z * 0.9 + (z > 0 ? 0 : Math.PI);
      m.castShadow = true;
      w.add(m);
      w.rotation.x = z * 0.5;
      arms.push(w);
    }
    armPair(b.skin, 76, 36, '#ffd24a');
    arms.splice(0, 2); // wings flap separately
    head = new THREE.Group();
    head.position.set(26, 100, 0);
    body.add(head);
    sph(head, b.skin, [0, 0, 0], [24, 22, 24]);
    sph(head, b.skin, [24, -6, 0], [20, 12, 15]);
    for (const z of [-1, 1]) {
      sph(head, '#fff', [10, 8, z * 12], 6);
      sph(head, '#facc15', [14, 8, z * 12.5], 3.4);
      cone(head, '#f4ead2', [-6, 24, z * 12], [5, 22, 5], { rot: [z * 0.3, 0, 0.5] });
      sph(head, '#220', [38, -2, z * 5], 2);
    }
    for (const z of [-6, 0, 6]) cone(head, '#fff', [34, -16, z], [2.2, 6, 2.2], { rot: [0, 0, Math.PI] });
    const fire = new THREE.Group();
    fire.position.set(42, -6, 0);
    head.add(fire);
    cone(fire, '#ff9a1f', [10, 0, 0], [7, 24, 7], { rot: [0, 0, -Math.PI / 2], emissive: '#ff6a1f', ei: 1.2, noCast: true });
    cone(fire, '#ffe27a', [6, 0, 0], [4, 14, 4], { rot: [0, 0, -Math.PI / 2], emissive: '#ffcf3f', ei: 1.4, noCast: true });
    extra = (t) => {
      const f = 0.8 + Math.sin(t * 20) * 0.25;
      fire.scale.set(f, 1 + Math.sin(t * 17) * 0.2, 1);
    };
    // wings are the last two groups of body
    const wings = body.children.filter((c) => c.position.y === 84);
    const prev = extra;
    extra = (t) => {
      prev?.(t);
      wings.forEach((w, i) => (w.rotation.x = (i ? 1 : -1) * (0.5 + Math.sin(t * 3) * 0.25)));
    };
  }

  const rig: Rig = {
    root, mats: collectMats(root), top: 160,
    update(t, p) {
      const sw = Math.sin(p.walk * 8);
      const k = mv(t, p.moving);
      legs.forEach((l, i) => (l.rotation.z = (i ? -1 : 1) * sw * 0.45 * k));
      body.position.y = Math.abs(sw) * 4 * k + Math.sin(t * 2) * 1.2;
      const wind = p.windup > 0;
      arms.forEach((a, i) => (a.rotation.z = wind ? 2.6 + Math.sin(t * 25) * 0.1 : (i ? 1 : -1) * sw * 0.5 * k));
      head && (head.rotation.y = Math.sin(t * 1.3) * 0.12);
      body.scale.setScalar(1 + Math.sin(t * 2) * 0.012);
      extra?.(t);
    },
  };
  return rig;
}

// ---------------------------------------------------------------- trees & rocks
export interface PropRig {
  root: THREE.Group;
  /** Gentle wind sway. */
  sway: THREE.Object3D;
  height: number;
}

export function buildTree(area: number, seed: number): PropRig {
  const a = AREAS[area];
  const rnd = mulberry(Math.floor(seed) + 3);
  const root = new THREE.Group();
  const sway = new THREE.Group();
  root.add(sway);
  const kind = a.tree;
  if (kind === 'cactus') {
    cyl(sway, a.leaf[0], [0, 46, 0], [10, 92, 10]);
    sph(sway, a.leaf[0], [0, 92, 0], 10);
    cyl(sway, a.leaf[0], [-20, 48, 0], [6, 26, 6], { rot: [0, 0, Math.PI / 2] });
    cyl(sway, a.leaf[0], [-30, 62, 0], [6, 28, 6]);
    cyl(sway, a.leaf[0], [20, 62, 0], [6, 24, 6], { rot: [0, 0, Math.PI / 2] });
    cyl(sway, a.leaf[0], [30, 76, 0], [6, 30, 6]);
    sph(sway, '#ff6f91', [0, 100, 3], 5);
    for (let i = 0; i < 8; i++) box(sway, a.leaf[1], [Math.cos(i) * 9.6, 20 + i * 9, Math.sin(i) * 9.6], [1.4, 8, 1.4], { noCast: true });
    return { root, sway, height: 104 };
  }
  const trunk = kind === 'burnt' ? '#33232b' : '#a8703d';
  cyl(root, trunk, [0, 20, 0], [8, 42, 8]);
  cyl(root, darken(trunk, 0.35), [0, 3, 0], [11, 8, 11]);
  if (kind === 'pine') {
    for (let i = 0; i < 4; i++) {
      const w = 40 - i * 8;
      cone(sway, a.leaf[i % 2], [0, 40 + i * 22, 0], [w, 38, w]);
      cone(sway, '#f4fbff', [0, 40 + i * 22 + 11, 0], [w * 0.86, 22, w * 0.86], { noCast: true });
    }
    cone(sway, '#f4fbff', [0, 40 + 3 * 22 + 22, 0], [8, 18, 8]);
    return { root, sway, height: 134 };
  }
  const L = a.leaf[0];
  const H = a.leaf[1];
  const blobs: [number, number, number, number][] = [[-20, 50, 4, 24], [22, 52, -2, 23], [0, 74, 0, 32], [4, 56, 18, 22], [-2, 54, -20, 21]];
  blobs.forEach(([x, y, z, r], i) => {
    part(sway, ICO, i === 2 ? H : L, [x, y, z], [r * (0.95 + rnd() * 0.12), r * 0.9, r * (0.95 + rnd() * 0.12)]);
  });
  if (kind === 'oak') for (const [x, y, z] of [[-24, 46, 18], [14, 84, 14], [28, 56, 12], [-8, 60, -26]] as const) sph(sway, '#ff4d4d', [x, y, z], 3.6);
  if (kind === 'burnt') for (const [x, y, z] of [[0, 52, 22], [-24, 60, 0], [20, 90, -4]] as const) sph(sway, '#ff7a2f', [x, y, z], 4, { emissive: '#ff5a1f', ei: 1 });
  return { root, sway, height: 108 };
}

export function buildRock(area: number, seed: number, scale = 1): THREE.Group {
  const a = AREAS[area];
  const rnd = mulberry(Math.floor(seed) + 11);
  const g = new THREE.Group();
  const [c1, c2] = a.rock;
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.82 + rnd() * 0.3;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * (k * 0.9), pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(c1));
  m.scale.set(30 * scale, 24 * scale, 27 * scale);
  m.position.y = 14 * scale;
  m.castShadow = true;
  g.add(m);
  const top = new THREE.Mesh(geo, mat(c2));
  top.scale.set(18 * scale, 11 * scale, 16 * scale);
  top.position.set(-3 * scale, 28 * scale, -2 * scale);
  top.rotation.y = rnd() * 3;
  top.castShadow = true;
  g.add(top);
  const style = a.tree === 'pine' ? 'snow' : a.tree === 'burnt' ? 'lava' : a.tree === 'oak' ? 'moss' : 'plain';
  if (style === 'snow') part(g, ICO0, '#f4fbff', [-2 * scale, 34 * scale, -2 * scale], [15 * scale, 7 * scale, 13 * scale], { noCast: true });
  if (style === 'moss') part(g, ICO0, '#5fae4a', [4 * scale, 33 * scale, 3 * scale], [11 * scale, 5 * scale, 10 * scale], { noCast: true });
  if (style === 'lava') for (let i = 0; i < 4; i++) box(g, '#ff7a2f', [(rnd() - 0.5) * 30 * scale, (12 + rnd() * 18) * scale, 20 * scale * (rnd() > 0.5 ? 1 : -1)], [3 * scale, 12 * scale, 3 * scale], { emissive: '#ff5a1f', ei: 1.2, rot: [0, 0, rnd() * 3], noCast: true });
  for (let i = 0; i < 3; i++) part(g, ICO0, c1, [(rnd() - 0.5) * 60 * scale, 3 * scale, (rnd() - 0.2) * 40 * scale], (3 + rnd() * 3) * scale, { noCast: true });
  return g;
}

/** The little stump / pile of rubble left behind while a tree or rock regrows. */
export function buildStump(isTree: boolean, area: number): THREE.Group {
  const g = new THREE.Group();
  if (isTree) {
    cyl(g, area === 3 ? '#33232b' : '#8a5a2b', [0, 5, 0], [10, 10, 10]);
    cyl(g, '#d9b27a', [0, 10.2, 0], [8.6, 0.6, 8.6], { noCast: true });
  } else {
    for (let i = 0; i < 4; i++) part(g, ICO0, AREAS[area].rock[0], [(i - 1.5) * 9, 4, (i % 2) * 6 - 3], 6 + (i % 2) * 2);
  }
  return g;
}

// ---------------------------------------------------------------- projectiles
export function buildProjectile(kind: WeaponId | 'enemy', color: string, r: number): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'enemy') sph(g, color, [0, 0, 0], r, { emissive: color, ei: 0.7, noCast: true });
  else if (kind === 'banana' || kind === 'plunger') {
    const w = buildWeapon(kind);
    w.position.x = kind === 'banana' ? -14 : -30;
    g.add(w);
  } else {
    sph(g, '#f4b942', [0, 0, 0], [12, 7, 12]);
    sph(g, '#6fbf4a', [-4, 5, 0], 4.4);
    sph(g, '#e4574c', [4, 5, 3], 3.6);
  }
  return g;
}

export { lighten, darken };
