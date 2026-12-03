/** Tuning data for Bonk Lands. World units are roughly CSS pixels at zoom 1. */

/** The original layout was drawn for 1600-unit lands; every land is now LS times wider and taller. */
export const LS = 1.5;
export const AREA = 1600 * LS;
/** Maps a point of the original 3200-unit layout into the bigger world. */
export const fromOld = (x: number, y: number) => ({
  x: Math.floor(x / 1600) * AREA + (x % 1600) * LS,
  y: Math.floor(y / 1600) * AREA + (y % 1600) * LS,
});
export const WORLD = AREA * 2;
export const WALL = 56;
export const GATE_W = 230;

export const SPAWN = fromOld(340, 2860);
export const PLAYER_R = 18;
export const BASE_STATS = { maxHp: 100, damage: 8, regen: 0.6 };
export const PLAYER_SPEED = 190;
/** Multiplies every weapon cooldown (higher = slower attacks). */
export const ATTACK_SLOW = 1.5;
export const HOTBAR_SIZE = 5;
export const MAX_WEAPON_LEVEL = 10;

export type RewardKind = 'maxHp' | 'damage' | 'regen';
export interface Reward {
  kind: RewardKind;
  amount: number;
  /** Rare, bigger roll. */
  rare: boolean;
}

export const REWARD_COLOR: Record<RewardKind, string> = {
  maxHp: '#ff5d73',
  damage: '#ff9f1c',
  regen: '#35d07f',
};
export const REWARD_NAME: Record<RewardKind, string> = {
  maxHp: 'Max HP',
  damage: 'Damage',
  regen: 'Regen',
};

/** Min / max reward per area tier. */
export const REWARD_RANGE: Record<RewardKind, [number, number][]> = {
  maxHp: [[0.5, 1.5], [1, 3], [2, 4], [3, 7]],
  damage: [[0.1, 0.3], [0.2, 0.6], [0.4, 1], [0.7, 1.5]],
  regen: [[0.01, 0.04], [0.03, 0.07], [0.05, 0.1], [0.08, 0.18]],
};

export const RESPAWN = { tree: 30, rock: 40, warrior: 75, special: 150 };

export interface AreaDef {
  name: string;
  x: number;
  y: number;
  ground: string;
  ground2: string;
  detail: string;
  wall: string;
  wallTop: string;
  map: string;
  tree: 'oak' | 'cactus' | 'pine' | 'burnt';
  leaf: [string, string];
  rock: [string, string];
  warrior: { name: string; skin: string; cloth: string; ranged: string };
  special: string;
  boss: { name: string; skin: string; cloth: string };
}

/** Index order is the unlock order: bottom-left → bottom-right → top-right → top-left. */
export const AREAS: AreaDef[] = [
  {
    name: 'Giggle Meadow', x: 0, y: AREA,
    ground: '#8fd460', ground2: '#83c955', detail: '#6fb344', wall: '#8a6a4a', wallTop: '#b08c63', map: '#7cc653',
    tree: 'oak', leaf: ['#3fa34d', '#62c465'], rock: ['#9aa3b5', '#c3cad8'],
    warrior: { name: 'Grumpy Gobbo', skin: '#a6c44a', cloth: '#8a4b2d', ranged: 'Pebble Goblin' },
    special: 'Sir Sniffles',
    boss: { name: 'KING MOOBERT', skin: '#f2e9e1', cloth: '#7b3fb8' },
  },
  {
    name: 'Sizzle Sands', x: AREA, y: AREA,
    ground: '#f2cf7e', ground2: '#eac46f', detail: '#d7a856', wall: '#a86d3a', wallTop: '#d0935a', map: '#e8be62',
    tree: 'cactus', leaf: ['#3e9b6b', '#58bb86'], rock: ['#c98756', '#e6ab78'],
    warrior: { name: 'Sand Bandit', skin: '#e0a070', cloth: '#c4453d', ranged: 'Dune Spitter' },
    special: 'Madame Mirage',
    boss: { name: 'PHARAOH FLUFF', skin: '#e9c46a', cloth: '#1d7fbf' },
  },
  {
    name: 'Brrr Peaks', x: AREA, y: 0,
    ground: '#e8f4fb', ground2: '#dcecf6', detail: '#b9d6ea', wall: '#6f93b5', wallTop: '#a9cbe4', map: '#cfe6f5',
    tree: 'pine', leaf: ['#2f7d6d', '#47a08c'], rock: ['#8fb4d6', '#cbe3f7'],
    warrior: { name: 'Frost Grunt', skin: '#9fd0e8', cloth: '#3d5a98', ranged: 'Snow Lobber' },
    special: 'Granny Glacier',
    boss: { name: 'YETI BETTY', skin: '#f4fbff', cloth: '#e0567a' },
  },
  {
    name: 'Mount Ouchie', x: 0, y: 0,
    ground: '#574452', ground2: '#4d3b49', detail: '#7a3d3a', wall: '#2c1f2b', wallTop: '#5a3a46', map: '#6a4450',
    tree: 'burnt', leaf: ['#d9622b', '#ff9a3c'], rock: ['#3a3140', '#5d4f66'],
    warrior: { name: 'Lava Imp', skin: '#e5533d', cloth: '#33202e', ranged: 'Ember Imp' },
    special: 'The Hot Chef',
    boss: { name: 'DRAGON DEREK', skin: '#c9313d', cloth: '#ffb020' },
  },
];

export const RESOURCE_HP = { tree: [60, 150, 320, 600], rock: [90, 220, 450, 850] };
export const WARRIOR = { hp: [110, 320, 700, 1400], dmg: [12, 24, 40, 62] };
export const SPECIAL = { hp: [400, 1000, 2200, 4200], dmg: [16, 30, 50, 75] };
export const BOSS = { hp: [3000, 9000, 22000, 50000], dmg: [34, 60, 95, 145] };

export type WeaponId =
  | 'chicken' | 'pan' | 'baguette' | 'banana' | 'trout' | 'plunger' | 'hammer' | 'disco' | 'taco';

export interface WeaponDef {
  name: string;
  blurb: string;
  kind: 'melee' | 'boomerang' | 'shot';
  damage: number;
  cooldown: number;
  range: number;
  /** Melee swing width in radians. */
  arc: number;
  knock: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  chicken: { name: 'Rubber Chicken', blurb: 'Squeaky. Humble. Yours.', kind: 'melee', damage: 6, cooldown: 0.42, range: 66, arc: 2, knock: 120, color: '#ffd23f' },
  pan: { name: 'Frying Pan', blurb: 'BONG. Huge knockback.', kind: 'melee', damage: 15, cooldown: 0.56, range: 70, arc: 1.9, knock: 330, color: '#5c6270' },
  baguette: { name: 'Stale Baguette', blurb: 'Long reach, crusty hits.', kind: 'melee', damage: 11, cooldown: 0.38, range: 96, arc: 1.7, knock: 130, color: '#d99a4e' },
  banana: { name: 'Banana-rang', blurb: 'Flies out and comes back.', kind: 'boomerang', damage: 16, cooldown: 0.7, range: 270, arc: 0, knock: 90, color: '#ffe135' },
  trout: { name: 'Mega Trout', blurb: 'Wide, wet slaps.', kind: 'melee', damage: 30, cooldown: 0.55, range: 88, arc: 2.9, knock: 220, color: '#6fb7c9' },
  plunger: { name: 'Plunger Blaster', blurb: 'Fast long-range plungers.', kind: 'shot', damage: 32, cooldown: 0.46, range: 380, arc: 0, knock: 110, color: '#e4574c' },
  hammer: { name: 'Squeaky Hammer', blurb: 'Hits everything around you.', kind: 'melee', damage: 62, cooldown: 0.8, range: 96, arc: Math.PI * 2, knock: 360, color: '#ff6fb5' },
  disco: { name: 'Disco Saber', blurb: 'Blazing fast and groovy.', kind: 'melee', damage: 66, cooldown: 0.28, range: 98, arc: 2.2, knock: 100, color: '#9d7bff' },
  taco: { name: 'Taco Cannon', blurb: 'Explosive lunch.', kind: 'shot', damage: 105, cooldown: 0.72, range: 400, arc: 0, knock: 260, color: '#f4a830' },
};

/** Weapons each area's special warrior can hand out. */
export const AREA_WEAPONS: WeaponId[][] = [
  ['pan', 'baguette'],
  ['banana', 'trout'],
  ['plunger', 'hammer'],
  ['disco', 'taco'],
];

export const weaponDamage = (id: WeaponId, level: number) =>
  Math.round(WEAPONS[id].damage * (1 + 0.28 * (level - 1)) + 2 * (level - 1));
