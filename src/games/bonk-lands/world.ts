import { AREA, AREAS, GATE_W, LS, SPAWN, WALL, WORLD, fromOld } from './config';
import { KEEP_OUT, SOLIDS } from './landmarks';
import { mulberry } from './world-rng';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Gate extends Rect {
  /** Opens once boss `index` is beaten, giving access to area index + 1. */
  index: number;
}

const H = WALL / 2;
const G = GATE_W / 2;
const C = AREA / 2;

/** Border walls between areas (always solid). Gate openings are left out. */
export const WALLS: Rect[] = [
  // area 0 | area 1
  { x: AREA - H, y: AREA, w: WALL, h: C - G },
  { x: AREA - H, y: AREA + C + G, w: WALL, h: C - G },
  // area 1 | area 2
  { x: AREA, y: AREA - H, w: C - G, h: WALL },
  { x: AREA + C + G, y: AREA - H, w: C - G, h: WALL },
  // area 2 | area 3
  { x: AREA - H, y: 0, w: WALL, h: C - G },
  { x: AREA - H, y: C + G, w: WALL, h: C - G },
  // area 3 | area 0 (no way through)
  { x: 0, y: AREA - H, w: AREA, h: WALL },
  // centre post
  { x: AREA - H, y: AREA - H, w: WALL, h: WALL },
];

export const GATES: Gate[] = [
  { index: 0, x: AREA - H, y: AREA + C - G, w: WALL, h: GATE_W },
  { index: 1, x: AREA + C - G, y: AREA - H, w: GATE_W, h: WALL },
  { index: 2, x: AREA - H, y: C - G, w: WALL, h: GATE_W },
];

export const BOSS_SPOTS = [fromOld(1340, 2400), fromOld(2400, 1890), fromOld(1890, 800), fromOld(420, 480)];

export const SPECIAL_SPOTS = [fromOld(820, 1930), fromOld(2880, 2880), fromOld(2860, 340), fromOld(1220, 320)];

export const areaAt = (x: number, y: number): number => {
  const right = x >= AREA;
  if (y >= AREA) return right ? 1 : 0;
  return right ? 2 : 3;
};

export function circleHitsRect(x: number, y: number, r: number, q: Rect): boolean {
  const dx = x - Math.max(q.x, Math.min(x, q.x + q.w));
  const dy = y - Math.max(q.y, Math.min(y, q.y + q.h));
  return dx * dx + dy * dy < r * r;
}

/** Walls, closed gates, world edge and locked areas. `bossesDown` = number of bosses beaten. */
export function blocked(x: number, y: number, r: number, bossesDown: number): boolean {
  if (x < r || y < r || x > WORLD - r || y > WORLD - r) return true;
  if (areaAt(x, y) > bossesDown) return true;
  for (const w of WALLS) if (circleHitsRect(x, y, r, w)) return true;
  for (const g of GATES) if (g.index >= bossesDown && circleHitsRect(x, y, r, g)) return true;
  for (const s of SOLIDS) {
    if (s.k === 'r') {
      if (circleHitsRect(x, y, r, s)) return true;
    } else {
      const ex = (x - s.x) / (s.rx + r);
      const ey = (y - s.y) / (s.ry + r);
      if (ex * ex + ey * ey < 1) return true;
    }
  }
  return false;
}

export { mulberry };

export interface Deco {
  x: number;
  y: number;
  s: number;
  v: number;
  area: number;
}

export function makeDecorations(): Deco[] {
  const rnd = mulberry(1337);
  const out: Deco[] = [];
  AREAS.forEach((a, area) => {
    for (let i = 0; i < Math.round(230 * LS * LS); i++) {
      out.push({ area, x: a.x + 30 + rnd() * (AREA - 60), y: a.y + 30 + rnd() * (AREA - 60), s: 0.6 + rnd() * 0.8, v: Math.floor(rnd() * 5) });
    }
  });
  return out;
}

interface Spot {
  x: number;
  y: number;
}

/** Picks spread-out positions inside an area, keeping clear of walls, gates and landmarks. */
export function scatter(area: number, count: number, taken: Spot[], minGap: number, rnd: () => number): Spot[] {
  const a = AREAS[area];
  const keepOut: [Spot, number][] = [
    [SPAWN, 260],
    [BOSS_SPOTS[area], 250],
    [SPECIAL_SPOTS[area], 150],
    ...KEEP_OUT.filter((k) => k.area === area).map((k): [Spot, number] => [k, k.r]),
    ...GATES.map((g): [Spot, number] => [{ x: g.x + g.w / 2, y: g.y + g.h / 2 }, 220]),
  ];
  const out: Spot[] = [];
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    const p = { x: a.x + 90 + rnd() * (AREA - 180), y: a.y + 90 + rnd() * (AREA - 180) };
    if (keepOut.some(([q, d]) => Math.hypot(p.x - q.x, p.y - q.y) < d)) continue;
    if (taken.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < minGap)) continue;
    if (blocked(p.x, p.y, 70, 99)) continue; // never inside walls or scenery
    out.push(p);
    taken.push(p);
  }
  return out;
}
