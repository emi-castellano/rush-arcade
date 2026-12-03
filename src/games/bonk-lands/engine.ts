import { setBest } from '../../lib/storage';
import { music, sfx } from './audio';
import {
  ATTACK_SLOW, AREA, AREAS, AREA_WEAPONS, BASE_STATS, BOSS, HOTBAR_SIZE, MAX_WEAPON_LEVEL, PLAYER_R, PLAYER_SPEED,
  RESOURCE_HP, RESPAWN, REWARD_COLOR, REWARD_NAME, REWARD_RANGE, SPAWN, SPECIAL, WARRIOR, WEAPONS,
  weaponDamage, type Reward, type RewardKind, type WeaponId,
} from './config';
import { HEAL_ZONES } from './landmarks';
import { BOSS_SPOTS, SPECIAL_SPOTS, areaAt, blocked, mulberry, scatter } from './world';

const COMBO_TIME = 4.5;
const CRIT_CHANCE = 0.14;
const MILESTONES: [number, string][] = [[5, 'NICE!'], [10, 'GREAT!'], [20, 'AWESOME!'], [35, 'UNSTOPPABLE!'], [50, 'RAMPAGE!!'], [75, 'GODLIKE!!!'], [100, 'LEGENDARY!!!']];

const SAVE_KEY = 'rush-arcade.bonk-lands.save';

export interface Resource {
  type: 'tree' | 'rock';
  area: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  reward: Reward;
  dead: number; // respawn countdown, 0 = alive
  shake: number;
  grow: number;
  hurt: number; // seconds the health bar stays up after a hit
}

export type EnemyRole = 'warrior' | 'special' | 'boss';

export interface Enemy {
  role: EnemyRole;
  ranged: boolean;
  area: number;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  reward: Reward | null;
  dead: number;
  aggro: boolean;
  facing: number;
  cooldown: number;
  windup: number; // >0 while telegraphing an attack
  move: 'hit' | 'slam' | 'volley' | 'charge';
  charge: number;
  kx: number;
  ky: number;
  flash: number;
  grow: number;
  walk: number;
  wanderX: number;
  wanderY: number;
  wanderT: number;
  attackCount: number;
  squash: number;
  /** Rare golden goblin that flees and drops a jackpot. */
  treasure?: boolean;
  ttl?: number;
}

export interface Projectile {
  kind: WeaponId | 'enemy';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  age: number;
  color: string;
  returning: boolean;
  hit: Set<object>;
  crit?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  grav: number;
}

export interface Floater {
  crit?: boolean;
  age?: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

export interface Wave {
  x: number;
  y: number;
  r: number;
  max: number;
  dmg: number;
  hit: boolean;
  color: string;
}

/** Short-lived visual effects drawn by the renderer. */
export interface Fx {
  type: 'ring' | 'slash' | 'star' | 'glow';
  x: number;
  y: number;
  a: number;
  arc: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

/** A reward gem that bursts out of a kill and flies into the hero. */
export interface Orb {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  age: number;
  delay: number;
  color: string;
  size: number;
  last: boolean;
  text: string;
  textColor: string;
  rare: boolean;
}

export type QuestKind = 'tree' | 'rock' | 'warrior' | 'crit' | 'combo' | 'special';

export interface Quest {
  id: number;
  kind: QuestKind;
  target: number;
  progress: number;
  reward: Reward;
}

const QUEST_KINDS: QuestKind[] = ['tree', 'rock', 'warrior', 'crit', 'combo', 'special'];
export const questLabel = (q: Pick<Quest, 'kind' | 'target'>) =>
  ({
    tree: `Chop ${q.target} trees`,
    rock: `Mine ${q.target} rocks`,
    warrior: `Bonk ${q.target} warriors`,
    crit: `Land ${q.target} critical hits`,
    combo: `Reach a x${q.target} combo`,
    special: 'Defeat a ★ special warrior',
  })[q.kind];

export type Phase = 'ready' | 'play' | 'dead' | 'victory';

export interface Snapshot {
  phase: Phase;
  paused: boolean;
  inventory: boolean;
  hp: number;
  maxHp: number;
  damage: number;
  attack: number;
  regen: number;
  area: number;
  bossesDown: number;
  weapons: Partial<Record<WeaponId, number>>;
  hotbar: (WeaponId | null)[];
  active: number;
  boss: { name: string; hp: number; maxHp: number } | null;
  combo: number;
  comboFrac: number;
  callout: { text: string; id: number } | null;
  healing: boolean;
  quests: { id: number; label: string; progress: number; target: number; reward: string; color: string }[];
  banner: { title: string; sub: string; id: number } | null;
  hasSave: boolean;
}

interface SaveData {
  maxHp: number;
  damage: number;
  regen: number;
  bossesDown: number;
  weapons: Partial<Record<WeaponId, number>>;
  hotbar: (WeaponId | null)[];
  active: number;
}

function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SaveData;
    return s.maxHp > 0 && s.weapons?.chicken && Array.isArray(s.hotbar) ? s : null;
  } catch {
    return null;
  }
}

const w_color = (id: WeaponId) => WEAPONS[id].color;
/** How far a tree or rock can be hit from: wider than its trunk, because canopies and boulders are big. */
const hitR = (q: { type: 'tree' | 'rock'; r: number }) => q.r + (q.type === 'tree' ? 20 : 12);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const fmtReward = (r: Reward) => (r.kind === 'regen' ? `+${r.amount.toFixed(2)}/s` : `+${r.amount}`);

export class BonkEngine {
  phase: Phase = 'ready';
  paused = false;
  inventory = false;
  time = 0;

  player = {
    x: SPAWN.x, y: SPAWN.y, hp: BASE_STATS.maxHp, facing: 0, walk: 0, moving: false,
    cooldown: 0, swing: 0, swingDur: 0.2, swingHit: true, flash: 0, invuln: 0, kx: 0, ky: 0, vx: 0, vy: 0,
  };
  stats = { ...BASE_STATS };
  weapons: Partial<Record<WeaponId, number>> = { chicken: 1 };
  hotbar: (WeaponId | null)[] = ['chicken', null, null, null, null];
  active = 0;
  bossesDown = 0;

  resources: Resource[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  floaters: Floater[] = [];
  waves: Wave[] = [];
  shake = 0;
  fx: Fx[] = [];
  orbs: Orb[] = [];
  /** View effects, read by the renderer. */
  camKick = { x: 0, y: 0 };
  zoomPunch = 0;
  flash = 0;
  hurtFlash = 0;
  pulse = 0;
  // game feel
  quests: Quest[] = [];
  private questId = 0;
  private treasureT = 40;
  private hitStop = 0;
  private slow = 0;
  private combo = 0;
  private comboT = 0;
  private callout: Snapshot['callout'] = null;
  private calloutT = 0;
  private heartT = 0;
  private pickupN = 0;
  private sinceHurt = 9;
  private healT = 0;
  healing = false;

  // input
  private keys = new Set<string>();
  joy = { x: 0, y: 0 };

  private banner: Snapshot['banner'] = null;
  private bannerT = 0;
  private deadT = 0;
  private stepT = 0;
  private saveT = 0;
  private emitT = 0;
  private area = 0;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;
  private hasSave = loadSave() !== null;

  constructor() {
    this.populate();
    this.snapshot = this.build();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    this.snapshot = this.build();
    this.listeners.forEach((f) => f());
  }

  get weapon(): WeaponId {
    return this.hotbar[this.active] ?? 'chicken';
  }

  get attackPower() {
    return Math.round(this.stats.damage + weaponDamage(this.weapon, this.weapons[this.weapon] ?? 1));
  }

  private build(): Snapshot {
    const boss = this.enemies.find((e) => e.role === 'boss' && !e.dead && e.aggro);
    return {
      phase: this.phase,
      paused: this.paused,
      inventory: this.inventory,
      hp: Math.max(0, Math.ceil(this.player.hp)),
      maxHp: Math.round(this.stats.maxHp),
      damage: Math.round(this.stats.damage),
      attack: this.attackPower,
      regen: this.stats.regen,
      area: this.area,
      bossesDown: this.bossesDown,
      weapons: { ...this.weapons },
      hotbar: [...this.hotbar],
      active: this.active,
      boss: boss ? { name: AREAS[boss.area].boss.name, hp: Math.ceil(boss.hp), maxHp: boss.maxHp } : null,
      combo: this.combo,
      comboFrac: this.combo ? Math.max(0, this.comboT / COMBO_TIME) : 0,
      callout: this.callout,
      healing: this.healing,
      quests: this.quests.map((q) => ({ id: q.id, label: questLabel(q), progress: q.progress, target: q.target, reward: `${fmtReward(q.reward)} ${REWARD_NAME[q.reward.kind]}`, color: REWARD_COLOR[q.reward.kind] })),
      banner: this.banner,
      hasSave: this.hasSave,
    };
  }

  // ------------------------------------------------------------ setup

  private rollReward(area: number, kinds: RewardKind[]): Reward {
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const [lo, hi] = REWARD_RANGE[kind][area];
    const rare = Math.random() < 0.04;
    let amount = rare ? hi * 2 : lo + Math.random() * (hi - lo);
    amount = kind === 'regen' ? Math.round(amount * 100) / 100 : kind === 'damage' ? Math.round(amount * 10) / 10 : Math.round(amount);
    return { kind, amount, rare };
  }

  private makeEnemy(role: EnemyRole, area: number, x: number, y: number, ranged = false): Enemy {
    const table = role === 'boss' ? BOSS : role === 'special' ? SPECIAL : WARRIOR;
    const e: Enemy = {
      role, ranged, area, homeX: x, homeY: y, x, y,
      r: role === 'boss' ? 52 : role === 'special' ? 26 : 19,
      hp: table.hp[area], maxHp: table.hp[area], dmg: table.dmg[area],
      speed: role === 'boss' ? 120 : role === 'special' ? 165 : 140 + area * 10,
      reward: null, dead: 0, aggro: false, facing: Math.PI / 2, cooldown: 1, windup: 0, move: 'hit', charge: 0,
      kx: 0, ky: 0, flash: 0, grow: 1, walk: Math.random() * 6, wanderX: x, wanderY: y, wanderT: Math.random() * 3,
      attackCount: 0, squash: 0,
    };
    if (role === 'warrior') e.reward = this.rollReward(area, ['regen', 'damage', 'maxHp']);
    return e;
  }

  private populate() {
    const rnd = mulberry(Math.floor(Math.random() * 1e9));
    this.resources = [];
    this.enemies = [];
    AREAS.forEach((_, area) => {
      const taken: { x: number; y: number }[] = [];
      const add = (type: 'tree' | 'rock', count: number) => {
        for (const p of scatter(area, count, taken, 125, rnd)) {
          const hp = RESOURCE_HP[type][area];
          this.resources.push({
            type, area, x: p.x, y: p.y, r: type === 'tree' ? 17 : 26, hp, maxHp: hp,
            reward: this.rollReward(area, ['maxHp', 'damage']), dead: 0, shake: 0, grow: 1, hurt: 0,
          });
        }
      };
      add('tree', 16);
      add('rock', 10);
      scatter(area, 9, taken, 130, rnd).forEach((p, i) => this.enemies.push(this.makeEnemy('warrior', area, p.x, p.y, i % 3 === 2)));
      const sp = SPECIAL_SPOTS[area];
      this.enemies.push(this.makeEnemy('special', area, sp.x, sp.y));
      const bs = BOSS_SPOTS[area];
      const boss = this.makeEnemy('boss', area, bs.x, bs.y);
      if (area < this.bossesDown) boss.dead = Infinity;
      this.enemies.push(boss);
    });
  }

  start(resume: boolean) {
    const save = resume ? loadSave() : null;
    this.stats = save ? { maxHp: save.maxHp, damage: save.damage, regen: save.regen } : { ...BASE_STATS };
    this.weapons = save ? { ...save.weapons } : { chicken: 1 };
    this.hotbar = save ? Array.from({ length: HOTBAR_SIZE }, (_, i) => save.hotbar[i] ?? null) : ['chicken', null, null, null, null];
    this.active = save ? save.active : 0;
    this.bossesDown = save ? save.bossesDown : 0;
    this.populate();
    this.resetPlayer();
    this.treasureT = 40;
    this.quests = [];
    while (this.quests.length < 3) this.quests.push(this.newQuest(this.quests.map((q) => q.kind)));
    this.phase = 'play';
    this.paused = false;
    this.inventory = false;
    this.say('Giggle Meadow', save ? 'Welcome back, hero.' : 'Chop, mine and bonk to get stronger.');
    this.save();
    this.emit();
  }

  private resetPlayer() {
    Object.assign(this.player, { x: SPAWN.x, y: SPAWN.y, hp: this.stats.maxHp, cooldown: 0, swing: 0, swingHit: true, invuln: 1.5, kx: 0, ky: 0, vx: 0, vy: 0, flash: 0 });
    this.projectiles = [];
    this.waves = [];
    this.orbs = [];
    this.fx = [];
    this.combo = 0;
    this.enemies = this.enemies.filter((q) => !q.treasure);
    this.area = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      Object.assign(e, { x: e.homeX, y: e.homeY, hp: e.maxHp, aggro: false, windup: 0, charge: 0, kx: 0, ky: 0 });
    }
  }

  save() {
    if (this.phase === 'ready') return;
    const data: SaveData = {
      ...this.stats, bossesDown: this.bossesDown, weapons: this.weapons, hotbar: this.hotbar, active: this.active,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.hasSave = true;
    } catch {
      /* storage unavailable */
    }
  }

  private say(title: string, sub: string, time = 3) {
    this.banner = { title, sub, id: (this.banner?.id ?? 0) + 1 };
    this.bannerT = time;
  }

  // ------------------------------------------------------------ input

  keyDown(code: string) {
    sfx.init();
    if (this.phase !== 'play') return;
    if (code === 'KeyI' || code === 'Tab' || code === 'KeyB') return this.toggleInventory();
    if (code === 'Escape' || code === 'KeyP') {
      if (this.inventory) return this.toggleInventory();
      return this.togglePause();
    }
    const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code);
    if (digit) return this.select(Number(digit[1]) - 1);
    if (code === 'KeyQ') return this.cycle(-1);
    if (code === 'KeyE') return this.cycle(1);
    this.keys.add(code);
  }

  keyUp(code: string) {
    this.keys.delete(code);
  }

  clearInput() {
    this.keys.clear();
    this.joy = { x: 0, y: 0 };
  }

  select(i: number) {
    if (!this.hotbar[i] || i === this.active) return;
    this.active = i;
    sfx.select();
    this.emit();
  }

  cycle(dir: number) {
    for (let n = 1; n < HOTBAR_SIZE; n++) {
      const i = (this.active + dir * n + HOTBAR_SIZE * n) % HOTBAR_SIZE;
      if (this.hotbar[i]) return this.select(i);
    }
  }

  /** Puts a weapon into a hot bar slot, swapping if it was already in another one. */
  assign(slot: number, id: WeaponId) {
    if (!this.weapons[id]) return;
    const from = this.hotbar.indexOf(id);
    const prev = this.hotbar[slot];
    if (from >= 0) this.hotbar[from] = prev;
    this.hotbar[slot] = id;
    if (!this.hotbar[this.active]) this.active = slot;
    sfx.select();
    this.save();
    this.emit();
  }

  clearSlot(slot: number) {
    if (this.hotbar.filter(Boolean).length <= 1 || !this.hotbar[slot]) return sfx.nope();
    this.hotbar[slot] = null;
    if (this.active === slot) this.active = this.hotbar.findIndex(Boolean);
    sfx.select();
    this.save();
    this.emit();
  }

  toggleInventory() {
    if (this.phase !== 'play') return;
    this.inventory = !this.inventory;
    this.paused = false;
    this.clearInput();
    sfx.select();
    this.emit();
  }

  togglePause() {
    if (this.phase !== 'play') return;
    this.paused = !this.paused;
    this.clearInput();
    this.emit();
  }

  continueAfterVictory() {
    this.phase = 'play';
    this.emit();
  }

  // ------------------------------------------------------------ simulation

  update(rawDt: number) {
    if (this.paused || this.inventory || this.phase === 'ready' || this.phase === 'victory') return;
    this.decayView(rawDt);
    // a few frozen frames on impact make hits feel heavy
    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
      // the freeze is only for show: attack timing keeps running so it can never swallow swings
      this.player.cooldown -= rawDt;
      return;
    }
    let dt = rawDt;
    if (this.slow > 0) {
      this.slow -= rawDt;
      dt = rawDt * 0.3;
    }
    this.time += dt;
    if (this.comboT > 0) {
      this.comboT -= rawDt;
      if (this.comboT <= 0) {
        this.combo = 0;
        this.emit();
      }
    }
    if (this.calloutT > 0) {
      this.calloutT -= rawDt;
      if (this.calloutT <= 0) {
        this.callout = null;
        this.emit();
      }
    }

    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.banner = null;
    }
    this.updateEffects(dt);

    if (this.phase === 'dead') {
      this.deadT -= dt;
      if (this.deadT <= 0) {
        this.resetPlayer();
        this.phase = 'play';
        sfx.respawn();
        this.burst(SPAWN.x, SPAWN.y - 20, '#fff2a8', 30, 220);
        this.emit();
      }
    } else {
      this.updatePlayer(dt);
    }

    this.updateResources(dt);
    if (this.phase === 'play') {
      this.treasureT -= dt;
      if (this.treasureT <= 0 && !this.enemies.some((q) => q.treasure && !q.dead)) this.spawnTreasure();
    }
    for (const e of this.enemies) this.updateEnemy(e, dt);
    if (this.enemies.some((q) => q.treasure && q.dead)) this.enemies = this.enemies.filter((q) => !(q.treasure && q.dead));
    this.updateProjectiles(dt);
    this.updateWaves(dt);

    const boss = this.enemies.find((e) => e.role === 'boss' && !e.dead && e.aggro);
    music.setTheme(boss ? 'boss' : (this.area as 0 | 1 | 2 | 3));
    const fighting = this.enemies.some((q) => !q.dead && q.aggro && q.area === this.area);
    music.setIntensity(boss ? 2 : fighting || this.combo >= 3 ? 1 : 0);

    this.saveT += dt;
    if (this.saveT > 5) {
      this.saveT = 0;
      this.save();
    }
    this.emitT += dt;
    if (this.emitT > 0.1) {
      this.emitT = 0;
      this.emit();
    }
  }

  private decayView(dt: number) {
    const k = Math.exp(-14 * dt);
    this.camKick.x *= k;
    this.camKick.y *= k;
    this.zoomPunch *= Math.exp(-5 * dt);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.6);
    this.pulse = Math.max(0, this.pulse - dt * 3);
  }

  private kick(dir: number, amount: number) {
    this.camKick.x += Math.cos(dir) * amount;
    this.camKick.y += Math.sin(dir) * amount;
  }

  private ring(x: number, y: number, r: number, color: string, life = 0.45) {
    this.fx.push({ type: 'ring', x, y, a: 0, arc: 0, r, life, max: life, color });
  }

  private star(x: number, y: number, r: number, color: string) {
    this.fx.push({ type: 'star', x, y, a: Math.random() * Math.PI, arc: 0, r, life: 0.22, max: 0.22, color });
  }

  private newQuest(avoid: QuestKind[]): Quest {
    const pool = QUEST_KINDS.filter((k) => !avoid.includes(k));
    const kind = pool[Math.floor(Math.random() * pool.length)];
    const tier = Math.min(AREAS.length - 1, this.bossesDown, this.area);
    const target = {
      tree: 4 + tier * 2, rock: 3 + tier * 2, warrior: 3 + tier * 2, crit: 5 + tier * 3, combo: 8 + tier * 6, special: 1,
    }[kind];
    const rk = (['maxHp', 'damage', 'regen'] as RewardKind[])[Math.floor(Math.random() * 3)];
    const amount = REWARD_RANGE[rk][tier][1] * (kind === 'special' ? 4 : 3);
    return {
      id: ++this.questId, kind, target, progress: 0,
      reward: { kind: rk, amount: rk === 'regen' ? Math.round(amount * 100) / 100 : rk === 'damage' ? Math.round(amount * 10) / 10 : Math.round(amount), rare: true },
    };
  }

  private questEvent(kind: QuestKind, value = 1) {
    let changed = false;
    this.quests = this.quests.map((q) => {
      if (q.kind !== kind) return q;
      changed = true;
      q.progress = kind === 'combo' ? Math.max(q.progress, value) : q.progress + value;
      if (q.progress < q.target) return q;
      // done: bank the reward, celebrate, roll a fresh goal
      this.grant(q.reward, this.player.x, this.player.y - 30);
      this.callout = { text: 'QUEST COMPLETE!', id: (this.callout?.id ?? 0) + 1 };
      this.calloutT = 1.8;
      this.flash = Math.max(this.flash, 0.3);
      this.ring(this.player.x, this.player.y, 140, '#ffd23f', 0.7);
      sfx.quest();
      return this.newQuest(this.quests.filter((o) => o !== q).map((o) => o.kind));
    });
    if (changed) this.emit();
  }

  private bumpCombo() {
    this.combo++;
    this.questEvent('combo', this.combo);
    this.comboT = COMBO_TIME;
    const hit = MILESTONES.find(([n]) => n === this.combo);
    if (hit) {
      this.callout = { text: hit[1], id: (this.callout?.id ?? 0) + 1 };
      this.calloutT = 1.6;
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + this.stats.maxHp * 0.12);
      this.pulse = 1;
      this.flash = Math.max(this.flash, 0.25);
      sfx.combo(MILESTONES.indexOf(hit));
    }
    this.emit();
  }

  private tryMove(o: { x: number; y: number }, dx: number, dy: number, r: number) {
    const free = (x: number, y: number) =>
      !blocked(x, y, r, this.bossesDown) &&
      !this.resources.some((q) => {
        if (q.dead) return false;
        const d = dist(x, y, q.x, q.y);
        // allow moving out of an overlap (e.g. something respawned against you)
        return d < r + q.r && d < dist(o.x, o.y, q.x, q.y);
      });
    if (free(o.x + dx, o.y)) o.x += dx;
    if (free(o.x, o.y + dy)) o.y += dy;
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.joy.x;
    let my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + this.joy.y;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    // ease towards the wanted velocity instead of snapping to it
    const ease = 1 - Math.exp(-(len > 0.05 ? 13 : 18) * dt);
    p.vx += (mx * PLAYER_SPEED - p.vx) * ease;
    p.vy += (my * PLAYER_SPEED - p.vy) * ease;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp < 4 && len < 0.05) p.vx = p.vy = 0;
    p.moving = sp > 22;
    if (sp > 0) this.tryMove(p, p.vx * dt, p.vy * dt, PLAYER_R);
    if (p.moving) {
      p.walk += dt * 11 * Math.min(1, sp / PLAYER_SPEED);
      if (p.swing <= 0 && len > 0.12) p.facing = Math.atan2(my, mx);
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.29;
        sfx.step(this.area);
        this.particles.push({ x: p.x, y: p.y + 12, vx: -p.vx * 0.14, vy: -20, life: 0.35, max: 0.35, size: 5, color: AREAS[this.area].detail, grav: 0 });
      }
    }
    if (p.kx || p.ky) {
      this.tryMove(p, p.kx * dt, p.ky * dt, PLAYER_R);
      const f = Math.exp(-9 * dt);
      p.kx = Math.abs(p.kx) < 5 ? 0 : p.kx * f;
      p.ky = Math.abs(p.ky) < 5 ? 0 : p.ky * f;
    }

    const area = areaAt(p.x, p.y);
    if (area !== this.area) {
      this.area = area;
      this.say(AREAS[area].name, area < this.bossesDown ? 'Boss defeated' : `Beware of ${AREAS[area].boss.name}`);
      this.emit();
    }

    p.flash = Math.max(0, p.flash - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.regen * dt);
    this.sinceHurt += dt;
    const inSpring = HEAL_ZONES.some((z) => Math.hypot(p.x - z.x, (p.y - z.y) / 0.62) < z.r);
    const heal = inSpring && this.sinceHurt > 1.5 && p.hp < this.stats.maxHp;
    if (heal !== this.healing) { this.healing = heal; this.emit(); }
    if (heal) {
      p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.02 * dt);
      this.healT -= dt;
      if (this.healT <= 0) {
        this.healT = 0.9;
        sfx.heal();
        this.ring(p.x, p.y + 4, 40, '#7dffb0', 0.7);
      }
      if (Math.random() < dt * 8) this.star(p.x + (Math.random() - 0.5) * 36, p.y - 20 - Math.random() * 30, 7, '#9dffc4');
    }
    if (p.hp / this.stats.maxHp < 0.3) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.85;
        sfx.heartbeat();
      }
    }

    p.cooldown -= dt;
    if (p.swing > 0) {
      p.swing -= dt;
      if (!p.swingHit && p.swing < p.swingDur * 0.55) {
        p.swingHit = true;
        this.resolveSwing();
      }
    }
    if (p.cooldown <= 0) this.startAttack();
  }

  private autoAim(range: number): number | null {
    const p = this.player;
    // melee swings only start once the target is genuinely in reach; no wasted whiffs
    const reach = range > 150 ? range * 1.15 : range * 1.08;
    let best: number | null = null;
    let bestD = Infinity;
    const consider = (x: number, y: number, r: number, bias: number) => {
      const d = dist(p.x, p.y, x, y) - r;
      if (d < reach && d + bias < bestD) {
        bestD = d + bias;
        best = Math.atan2(y - p.y, x - p.x);
      }
    };
    for (const e of this.enemies) if (!e.dead) consider(e.x, e.y, e.r, 0);
    for (const q of this.resources) if (!q.dead) consider(q.x, q.y, hitR(q), 25);
    return best;
  }

  private startAttack() {
    const p = this.player;
    const id = this.weapon;
    const w = WEAPONS[id];
    if (id === 'banana' && this.projectiles.some((q) => q.kind === 'banana')) return;
    const target = this.autoAim(w.range);
    if (target === null) return;
    p.facing = target;
    p.cooldown = w.cooldown * ATTACK_SLOW;
    p.swingDur = Math.min(0.3, w.cooldown * 0.8);
    p.swing = p.swingDur;
    p.swingHit = false;
    sfx.swing(id);
  }

  private resolveSwing() {
    const p = this.player;
    const id = this.weapon;
    const w = WEAPONS[id];
    const crit = Math.random() < CRIT_CHANCE;
    const dmg = this.attackPower * (crit ? 2 : 1);
    if (w.kind !== 'melee') {
      const speed = w.kind === 'boomerang' ? 520 : id === 'taco' ? 480 : 640;
      this.projectiles.push({
        kind: id, x: p.x + Math.cos(p.facing) * 26, y: p.y + Math.sin(p.facing) * 26,
        vx: Math.cos(p.facing) * speed, vy: Math.sin(p.facing) * speed,
        r: w.kind === 'boomerang' ? 16 : 11, dmg, life: w.range / speed, age: 0, color: w.color, returning: false, hit: new Set(), crit,
      });
      this.kick(p.facing + Math.PI, 2.5);
      p.kx -= Math.cos(p.facing) * 40;
      p.ky -= Math.sin(p.facing) * 40;
      return;
    }
    // the target may have shifted since the swing began: re-aim so a swing that started never whiffs
    const fresh = this.autoAim(w.range);
    if (fresh !== null) p.facing = fresh;
    this.fx.push({ type: 'slash', x: p.x, y: p.y - 14, a: p.facing, arc: Math.min(w.arc, Math.PI * 2), r: w.range, life: 0.2, max: 0.2, color: crit ? '#ffe45e' : w.color });
    p.kx += Math.cos(p.facing) * 85;
    p.ky += Math.sin(p.facing) * 85;
    if (id === 'hammer') {
      this.shake = Math.max(this.shake, 6);
      this.waves.push({ x: p.x, y: p.y, r: 10, max: w.range, dmg: 0, hit: true, color: w.color });
    }
    const inArc = (x: number, y: number, r: number) => {
      const d = dist(p.x, p.y, x, y);
      if (d > w.range * 1.12 + r) return false;
      return d < r + PLAYER_R + 6 || angleDiff(Math.atan2(y - p.y, x - p.x), p.facing) <= w.arc / 2 + Math.atan2(r, d);
    };
    let landed = false;
    for (const e of this.enemies) {
      if (!e.dead && inArc(e.x, e.y, e.r)) {
        this.hurtEnemy(e, dmg, Math.atan2(e.y - p.y, e.x - p.x), w.knock, crit);
        landed = true;
      }
    }
    for (const q of this.resources) {
      if (!q.dead && inArc(q.x, q.y, hitR(q))) {
        this.hurtResource(q, dmg, crit);
        landed = true;
      }
    }
    if (landed) {
      this.shake = Math.max(this.shake, 3);
      if (id === 'pan') sfx.bong();
      if (id === 'chicken' || id === 'hammer') sfx.squeak();
      if (id === 'trout') sfx.splat();
    }
  }

  private damageText(x: number, y: number, amount: number, color: string, crit = false) {
    this.floaters.push({
      x: x + (Math.random() - 0.5) * 20, y, text: crit ? `${Math.round(amount)}!` : String(Math.round(amount)),
      color: crit ? '#ff9f1c' : color, life: crit ? 1 : 0.7, size: crit ? 30 : 17, crit,
    });
  }

  private burst(x: number, y: number, color: string, n: number, speed: number, grav = 320) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      const life = 0.35 + Math.random() * 0.45;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life, max: life, size: 3 + Math.random() * 5, color, grav });
    }
  }

  private hurtResource(q: Resource, dmg: number, crit = false) {
    q.hp -= dmg;
    q.shake = 0.25;
    q.hurt = 3;
    const a = AREAS[q.area];
    this.damageText(q.x, q.y - (q.type === 'tree' ? 60 : 30), dmg, '#ffffff', crit);
    this.star(q.x, q.y - (q.type === 'tree' ? 30 : 10), crit ? 34 : 22, crit ? '#ffe45e' : '#ffffff');
    this.hitStop = Math.max(this.hitStop, crit ? 0.06 : 0.025);
    if (crit) this.shake = Math.max(this.shake, 5);
    if (q.type === 'tree') {
      sfx.chop();
      this.burst(q.x, q.y - 30, a.leaf[1], 6, 150);
    } else {
      sfx.mine();
      this.burst(q.x, q.y - 10, a.rock[1], 6, 160);
    }
    if (q.hp > 0) return;
    if (q.type === 'tree') {
      sfx.treeFall();
      this.burst(q.x, q.y - 50, a.leaf[0], 24, 220);
      this.burst(q.x, q.y - 10, '#a8703d', 10, 160);
    } else {
      sfx.rockBreak();
      this.burst(q.x, q.y - 8, a.rock[0], 26, 240);
    }
    q.dead = RESPAWN[q.type];
    this.questEvent(q.type);
    this.ring(q.x, q.y - 10, 70, q.type === 'tree' ? '#8be28f' : '#d7dcea');
    this.hitStop = Math.max(this.hitStop, 0.08);
    this.bumpCombo();
    this.grant(q.reward, q.x, q.y - (q.type === 'tree' ? 50 : 14));
  }

  private grant(r: Reward, sx?: number, sy?: number) {
    const p = this.player;
    this.stats[r.kind] = Math.round((this.stats[r.kind] + r.amount) * 100) / 100;
    if (r.kind === 'maxHp') p.hp = Math.min(this.stats.maxHp, p.hp + r.amount);
    const text = `${fmtReward(r)} ${REWARD_NAME[r.kind]}${r.rare ? '!!' : ''}`;
    // the stat is banked immediately; gems fly to the hero and announce it on arrival
    const n = (r.rare ? 9 : 4) + Math.min(5, Math.floor(this.combo / 4));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const s = 150 + Math.random() * 230;
      this.orbs.push({
        x: sx ?? p.x, y: sy ?? p.y - 30, ox: sx ?? p.x, oy: sy ?? p.y - 30,
        vx: Math.cos(ang) * s, vy: Math.sin(ang) * s - 120, age: 0, delay: i * 0.03,
        color: REWARD_COLOR[r.kind], size: r.rare ? 8 : 6, last: i === n - 1, text, textColor: REWARD_COLOR[r.kind], rare: r.rare,
      });
    }
    this.emit();
  }

  private hurtEnemy(e: Enemy, dmg: number, dir: number, knock: number, crit = false) {
    e.hp -= dmg;
    e.flash = 0.12;
    e.squash = 1;
    this.kick(dir, crit ? 9 : 4);
    if (crit) this.questEvent('crit');
    this.hitStop = Math.max(this.hitStop, crit ? 0.075 : 0.035);
    this.star(e.x - Math.cos(dir) * e.r * 0.4, e.y - e.r * 0.8, crit ? 46 : 28, crit ? '#ffe45e' : '#ffffff');
    if (crit) {
      this.shake = Math.max(this.shake, 7);
      this.flash = Math.max(this.flash, 0.12);
    }
    if (!e.aggro && !e.treasure) this.alert(e);
    const mass = e.role === 'boss' ? 0.08 : e.role === 'special' ? 0.5 : 1;
    e.kx += Math.cos(dir) * knock * mass * 1.6;
    e.ky += Math.sin(dir) * knock * mass * 1.6;
    this.damageText(e.x, e.y - e.r * 2, dmg, '#ffe45e', crit);
    this.burst(e.x, e.y - e.r * 0.7, crit ? '#ffd23f' : '#ffffff', crit ? 10 : 5, 180);
    sfx.hit(crit);
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy) {
    const a = AREAS[e.area];
    e.aggro = false;
    e.windup = 0;
    e.charge = 0;
    sfx.enemyDie();
    this.burst(e.x, e.y - e.r, e.role === 'boss' ? a.boss.cloth : a.warrior.skin, e.role === 'boss' ? 60 : 20, 260);
    this.ring(e.x, e.y - e.r * 0.6, e.role === 'boss' ? 200 : 90, e.role === 'boss' ? a.boss.cloth : '#ffffff', e.role === 'boss' ? 0.8 : 0.45);
    this.hitStop = Math.max(this.hitStop, e.role === 'boss' ? 0.22 : 0.1);
    if (e.role !== 'boss') this.bumpCombo();
    if (e.role !== 'boss') this.questEvent(e.role);
    if (e.treasure) {
      e.dead = Infinity;
      for (let i = 0; i < 3; i++) this.bumpCombo();
      this.flash = Math.max(this.flash, 0.5);
      for (let i = 0; i < 3; i++) this.ring(e.x, e.y - 20, 100 + i * 70, '#ffd23f', 0.5 + i * 0.2);
      this.burst(e.x, e.y - 20, '#ffd23f', 50, 320);
      this.callout = { text: 'JACKPOT!', id: (this.callout?.id ?? 0) + 1 };
      this.calloutT = 1.8;
      sfx.jackpot();
      if (e.reward) this.grant(e.reward, e.x, e.y - e.r);
      // a bonus second pick from the same pile
      const kind = (['maxHp', 'damage', 'regen'] as RewardKind[]).filter((k) => k !== e.reward?.kind)[Math.floor(Math.random() * 2)];
      const hi = REWARD_RANGE[kind][e.area][1] * 2;
      this.grant({ kind, amount: kind === 'regen' ? Math.round(hi * 100) / 100 : kind === 'damage' ? Math.round(hi * 10) / 10 : Math.round(hi), rare: true }, e.x, e.y - e.r);
      return;
    }
    if (e.role === 'warrior') {
      e.dead = RESPAWN.warrior;
      if (e.reward) this.grant(e.reward, e.x, e.y - e.r);
    } else if (e.role === 'special') {
      e.dead = RESPAWN.special;
      this.specialLoot(e.area);
    } else {
      e.dead = Infinity;
      this.bossBeaten(e);
    }
  }

  private specialLoot(area: number) {
    const missing = AREA_WEAPONS[area].filter((id) => !this.weapons[id]);
    const upgradable = (Object.keys(this.weapons) as WeaponId[]).filter((id) => (this.weapons[id] ?? 0) < MAX_WEAPON_LEVEL);
    // The first kill in an area always hands out a new weapon; after that it is a coin flip.
    const owned = AREA_WEAPONS[area].length - missing.length;
    if (missing.length && (owned === 0 || Math.random() < 0.5 || !upgradable.length)) {
      const id = missing[Math.floor(Math.random() * missing.length)];
      this.weapons[id] = 1;
      const slot = this.hotbar.indexOf(null);
      if (slot >= 0) {
        this.hotbar[slot] = id;
        this.active = slot;
      }
      sfx.newWeapon();
      this.flash = 0.7;
      this.ring(this.player.x, this.player.y, 150, w_color(id), 0.7);
      this.say(`NEW WEAPON: ${WEAPONS[id].name}`, slot >= 0 ? WEAPONS[id].blurb : 'Open your bag to put it on the hot bar.', 3.5);
    } else if (upgradable.length) {
      const id = upgradable.includes(this.weapon) ? this.weapon : upgradable[Math.floor(Math.random() * upgradable.length)];
      this.weapons[id] = (this.weapons[id] ?? 1) + 1;
      sfx.upgrade();
      this.flash = 0.45;
      this.ring(this.player.x, this.player.y, 130, '#ffd23f', 0.6);
      this.say(`${WEAPONS[id].name} → LV ${this.weapons[id]}`, `Weapon damage is now ${weaponDamage(id, this.weapons[id]!)}`, 3.5);
    } else {
      this.grant({ kind: 'damage', amount: REWARD_RANGE.damage[area][1] * 3, rare: true });
    }
    this.save();
    this.emit();
  }

  private bossBeaten(e: Enemy) {
    this.bossesDown = Math.max(this.bossesDown, e.area + 1);
    this.shake = 16;
    this.slow = 1.6;
    this.flash = 1;
    this.zoomPunch = 1;
    this.bumpCombo();
    for (let i = 0; i < 4; i++) this.fx.push({ type: 'ring', x: e.x, y: e.y - 40, a: 0, arc: 0, r: 160 + i * 110, life: 0.6 + i * 0.25, max: 0.6 + i * 0.25, color: i % 2 ? '#ffd23f' : '#ffffff' });
    sfx.unlock();
    music.duck(1.6);
    this.grant({ kind: 'maxHp', amount: REWARD_RANGE.maxHp[e.area][1] * 3, rare: true }, e.x, e.y - 50);
    this.stats.damage = Math.round((this.stats.damage + REWARD_RANGE.damage[e.area][1]) * 10) / 10;
    this.player.hp = this.stats.maxHp;
    this.projectiles = this.projectiles.filter((q) => q.kind !== 'enemy');
    this.waves = [];
    setBest('bonk-lands', this.bossesDown);
    if (this.bossesDown >= AREAS.length) {
      this.phase = 'victory';
      this.clearInput();
    } else {
      this.say(
        `${AREAS[e.area].boss.name} BONKED!`,
        `+${REWARD_RANGE.damage[e.area][1]} Damage · ${AREAS[this.bossesDown].name} is now unlocked`,
        4,
      );
    }
    this.save();
    this.emit();
  }

  private alert(e: Enemy) {
    e.aggro = true;
    if (e.role === 'boss') {
      sfx.bossRoar();
      this.shake = Math.max(this.shake, 8);
      this.zoomPunch = Math.max(this.zoomPunch, 0.7);
      this.hitStop = Math.max(this.hitStop, 0.12);
      e.cooldown = 1.2;
    } else {
      sfx.enemyAlert();
      this.floaters.push({ x: e.x, y: e.y - e.r * 3, text: '!', color: '#ff4d4d', life: 0.8, size: 30 });
    }
  }

  private hurtPlayer(dmg: number, dir: number) {
    const p = this.player;
    if (this.phase !== 'play' || p.invuln > 0) return;
    p.hp -= dmg;
    this.sinceHurt = 0;
    p.flash = 0.18;
    p.invuln = 0.35;
    p.kx += Math.cos(dir) * 260;
    p.ky += Math.sin(dir) * 260;
    this.shake = Math.max(this.shake, 8);
    this.hurtFlash = 1;
    this.hitStop = Math.max(this.hitStop, 0.07);
    this.kick(dir, 10);
    this.comboT = Math.min(this.comboT, 1.5);
    this.damageText(p.x, p.y - 50, dmg, '#ff5d5d');
    sfx.hurt();
    if (p.hp <= 0) {
      p.hp = 0;
      this.phase = 'dead';
      this.deadT = 2.6;
      this.clearInput();
      sfx.die();
      music.duck(2);
      this.burst(p.x, p.y - 20, '#ffcf9e', 30, 260);
      this.save();
    }
    this.emit();
  }

  private updateResources(dt: number) {
    const p = this.player;
    for (const q of this.resources) {
      q.shake = Math.max(0, q.shake - dt);
      q.hurt = Math.max(0, q.hurt - dt);
      q.grow = Math.min(1, q.grow + dt * 2.5);
      if (!q.dead) continue;
      q.dead -= dt;
      if (q.dead > 0) continue;
      if (dist(p.x, p.y, q.x, q.y) < 90) {
        q.dead = 1; // wait for the hero to step away
        continue;
      }
      q.dead = 0;
      q.hp = q.maxHp;
      q.grow = 0;
      this.ring(q.x, q.y - 8, 50, '#fff7a8', 0.5);
      q.reward = this.rollReward(q.area, ['maxHp', 'damage']);
    }
  }

  private spawnTreasure() {
    const p = this.player;
    const area = areaAt(p.x, p.y);
    const a = AREAS[area];
    for (let i = 0; i < 40; i++) {
      const ang = Math.random() * Math.PI * 2;
      const d = 380 + Math.random() * 180;
      const x = p.x + Math.cos(ang) * d;
      const y = p.y + Math.sin(ang) * d;
      if (x < a.x + 140 || x > a.x + AREA - 140 || y < a.y + 140 || y > a.y + AREA - 140) continue;
      if (blocked(x, y, 24, this.bossesDown)) continue;
      const t = this.makeEnemy('warrior', area, x, y);
      t.treasure = true;
      t.ttl = 18;
      t.hp = t.maxHp = Math.round(WARRIOR.hp[area] * 1.3);
      t.dmg = 0;
      t.speed = 250;
      const kind = (['maxHp', 'damage', 'regen'] as RewardKind[])[Math.floor(Math.random() * 3)];
      t.reward = { kind, amount: kind === 'regen' ? Math.round(REWARD_RANGE[kind][area][1] * 400) / 100 : kind === 'damage' ? Math.round(REWARD_RANGE[kind][area][1] * 40) / 10 : Math.round(REWARD_RANGE[kind][area][1] * 4), rare: true };
      this.enemies.push(t);
      this.treasureT = 70 + Math.random() * 50;
      this.callout = { text: 'TREASURE GOBLIN!', id: (this.callout?.id ?? 0) + 1 };
      this.calloutT = 1.8;
      this.ring(x, y, 120, '#ffd23f', 0.8);
      this.burst(x, y - 20, '#ffd23f', 24, 240);
      sfx.treasure();
      this.emit();
      return;
    }
    this.treasureT = 10;
  }

  private updateTreasure(e: Enemy, dt: number) {
    const p = this.player;
    if (e.dead) return;
    e.flash = Math.max(0, e.flash - dt);
    e.squash = Math.max(0, e.squash - dt * 7);
    e.grow = Math.min(1, e.grow + dt * 2.5);
    e.ttl = (e.ttl ?? 0) - dt;
    if (e.ttl <= 0) {
      this.burst(e.x, e.y - 20, '#ffd23f', 30, 260);
      this.ring(e.x, e.y, 90, '#ffd23f', 0.5);
      e.dead = 1;
      return;
    }
    if (e.kx || e.ky) {
      this.tryMove(e, e.kx * dt, e.ky * dt, e.r * 0.7);
      const f = Math.exp(-10 * dt);
      e.kx = Math.abs(e.kx) < 5 ? 0 : e.kx * f;
      e.ky = Math.abs(e.ky) < 5 ? 0 : e.ky * f;
    }
    const a = AREAS[e.area];
    const away = Math.atan2(e.y - p.y, e.x - p.x);
    const near = dist(e.x, e.y, p.x, p.y) < 420;
    const ang = near ? away + Math.sin(this.time * 2.4 + e.homeX) * 0.7 : e.facing + Math.sin(this.time + e.homeY) * 0.3;
    const bx = e.x;
    const by = e.y;
    const sp = near ? e.speed : e.speed * 0.4;
    this.tryMove(e, Math.cos(ang) * sp * dt, Math.sin(ang) * sp * dt, e.r * 0.7);
    if (dist(bx, by, e.x, e.y) < sp * dt * 0.3) this.tryMove(e, Math.cos(ang + 1.6) * sp * dt, Math.sin(ang + 1.6) * sp * dt, e.r * 0.7);
    e.x = Math.max(a.x + 120, Math.min(a.x + AREA - 120, e.x));
    e.y = Math.max(a.y + 120, Math.min(a.y + AREA - 120, e.y));
    e.facing = ang;
    e.walk += dt * 18;
    if (Math.random() < dt * 14) this.particles.push({ x: e.x + (Math.random() - 0.5) * 16, y: e.y - 8, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: 0.5, max: 0.5, size: 4, color: '#ffe27a', grav: 0 });
  }

  private updateEnemy(e: Enemy, dt: number) {
    if (e.treasure) return this.updateTreasure(e, dt);
    const p = this.player;
    if (e.dead) {
      if (e.dead === Infinity) return;
      e.dead -= dt;
      if (e.dead > 0) return;
      if (dist(p.x, p.y, e.homeX, e.homeY) < 340) {
        e.dead = 2;
        return;
      }
      e.dead = 0;
      Object.assign(e, { x: e.homeX, y: e.homeY, hp: e.maxHp, grow: 0, kx: 0, ky: 0, cooldown: 1 });
      if (e.role === 'warrior') e.reward = this.rollReward(e.area, ['regen', 'damage', 'maxHp']);
      return;
    }
    e.flash = Math.max(0, e.flash - dt);
    e.squash = Math.max(0, e.squash - dt * 7);
    e.grow = Math.min(1, e.grow + dt * 2.5);
    e.cooldown -= dt;

    const d = dist(e.x, e.y, p.x, p.y);
    const sight = e.role === 'boss' ? 380 : e.role === 'special' ? 270 : 250;
    const leash = e.role === 'boss' ? 560 : 520;
    const reachable = this.phase === 'play' && areaAt(p.x, p.y) === e.area;
    // an enemy dragged past its leash must not re-notice the hero every frame (that froze the game with roars and hit-stops)
    const home = dist(e.x, e.y, e.homeX, e.homeY);
    if (!e.aggro && reachable && d < sight && home < leash * 0.9) this.alert(e);
    if (e.aggro && (!reachable || dist(e.x, e.y, e.homeX, e.homeY) > leash || d > sight * 2.4)) {
      e.aggro = false;
      e.windup = 0;
      e.charge = 0;
    }

    // enemies never leave their own area
    const a = AREAS[e.area];
    const pad = e.r + 34;
    const step = (dx: number, dy: number) => {
      this.tryMove(e, dx, dy, e.r * 0.7);
      e.x = Math.max(a.x + pad, Math.min(a.x + AREA - pad, e.x));
      e.y = Math.max(a.y + pad, Math.min(a.y + AREA - pad, e.y));
    };

    if (e.kx || e.ky) {
      step(e.kx * dt, e.ky * dt);
      const f = Math.exp(-10 * dt);
      e.kx = Math.abs(e.kx) < 5 ? 0 : e.kx * f;
      e.ky = Math.abs(e.ky) < 5 ? 0 : e.ky * f;
    }

    if (e.charge > 0) {
      e.charge -= dt;
      step(Math.cos(e.facing) * 520 * dt, Math.sin(e.facing) * 520 * dt);
      e.walk += dt * 20;
      if (d < e.r + PLAYER_R + 6) this.hurtPlayer(e.dmg, e.facing);
      return;
    }

    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) this.enemyStrike(e);
      return;
    }

    let tx: number;
    let ty: number;
    let speed = e.speed;
    if (e.aggro) {
      tx = p.x;
      ty = p.y;
      e.facing = Math.atan2(p.y - e.y, p.x - e.x);
      const reach = e.r + PLAYER_R + 20;
      const wantRange = e.ranged ? 260 : e.role === 'boss' ? 380 : reach;
      if (e.cooldown <= 0 && d < wantRange) return this.beginAttack(e, d);
      if (e.ranged && d < 150) {
        tx = e.x * 2 - p.x;
        ty = e.y * 2 - p.y;
        speed *= 0.7;
      } else if (d < (e.ranged ? 220 : reach - 6)) return;
    } else {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.2 * dt);
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = 2 + Math.random() * 3;
        const idle = e.role === 'boss' ? 30 : 80;
        e.wanderX = e.homeX + (Math.random() - 0.5) * idle * 2;
        e.wanderY = e.homeY + (Math.random() - 0.5) * idle * 2;
      }
      tx = e.wanderX;
      ty = e.wanderY;
      speed *= dist(e.x, e.y, e.homeX, e.homeY) > 180 ? 1.2 : 0.4;
      if (dist(e.x, e.y, tx, ty) < 6) return;
      e.facing = Math.atan2(ty - e.y, tx - e.x);
    }
    const ang = Math.atan2(ty - e.y, tx - e.x);
    const bx = e.x;
    const by = e.y;
    step(Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    // slide around trees and rocks instead of getting stuck on them
    if (dist(bx, by, e.x, e.y) < speed * dt * 0.35) step(Math.cos(ang + 1.4) * speed * dt, Math.sin(ang + 1.4) * speed * dt);
    e.walk += dt * 10;
  }

  private beginAttack(e: Enemy, d: number) {
    if (e.role === 'boss') {
      e.attackCount++;
      if (d < e.r + 90) e.move = e.attackCount % 3 === 0 ? 'volley' : 'slam';
      else if (e.area >= 1 && e.attackCount % 2 === 0) e.move = 'charge';
      else if (e.area >= 2 || e.attackCount % 3 === 0) e.move = 'volley';
      else return void (e.cooldown = 0.4);
      e.windup = e.move === 'slam' ? 0.85 : 0.7;
    } else {
      e.move = e.role === 'special' && ++e.attackCount % 3 === 0 ? 'volley' : 'hit';
      e.windup = e.role === 'special' ? 0.4 : 0.4;
    }
  }

  private enemyShot(e: Enemy, angle: number, speed: number, dmg: number) {
    const a = AREAS[e.area];
    this.projectiles.push({
      kind: 'enemy', x: e.x + Math.cos(angle) * e.r, y: e.y + Math.sin(angle) * e.r,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: e.role === 'boss' ? 13 : 9, dmg,
      life: 1.8, age: 0, color: e.role === 'boss' ? a.boss.cloth : a.leaf[1], returning: false, hit: new Set(),
    });
  }

  private enemyStrike(e: Enemy) {
    const p = this.player;
    const d = dist(e.x, e.y, p.x, p.y);
    const dir = Math.atan2(p.y - e.y, p.x - e.x);
    e.cooldown = e.role === 'boss' ? 1.1 : e.role === 'special' ? 0.85 : 1.0;
    if (e.move === 'slam') {
      sfx.slam();
      this.shake = Math.max(this.shake, 12);
      this.waves.push({ x: e.x, y: e.y, r: e.r, max: 190, dmg: e.dmg, hit: false, color: AREAS[e.area].boss.cloth });
    } else if (e.move === 'charge') {
      sfx.bossRoar();
      e.facing = dir;
      e.charge = 0.65;
    } else if (e.move === 'volley') {
      sfx.enemyShoot();
      const n = e.role === 'boss' ? 8 + e.area * 3 : 5;
      for (let i = 0; i < n; i++) {
        const ang = e.role === 'boss' ? dir + (i / n) * Math.PI * 2 : dir + (i - 2) * 0.22;
        this.enemyShot(e, ang, 250, Math.round(e.dmg * 0.6));
      }
    } else if (e.ranged) {
      sfx.enemyShoot();
      this.enemyShot(e, dir, 330, Math.round(e.dmg * 0.8));
    } else {
      sfx.enemySwing();
      if (d < e.r + PLAYER_R + 34) this.hurtPlayer(e.dmg, dir);
    }
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    this.projectiles = this.projectiles.filter((q) => {
      q.age += dt;
      q.life -= dt;
      if (q.kind === 'banana') {
        if (!q.returning && q.life <= 0) {
          q.returning = true;
          q.hit.clear();
        }
        if (q.returning) {
          const a = Math.atan2(p.y - q.y, p.x - q.x);
          q.vx = Math.cos(a) * 560;
          q.vy = Math.sin(a) * 560;
          if (dist(p.x, p.y, q.x, q.y) < 26 || q.age > 3) return false;
        }
      } else if (q.life <= 0) {
        if (q.kind === 'taco') this.explode(q);
        return false;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;

      if (q.kind === 'enemy') {
        if (dist(q.x, q.y, p.x, p.y) < q.r + PLAYER_R && this.phase === 'play') {
          this.hurtPlayer(q.dmg, Math.atan2(q.vy, q.vx));
          return false;
        }
        return !blocked(q.x, q.y, 3, this.bossesDown);
      }

      if (!q.returning && blocked(q.x, q.y, 3, this.bossesDown)) {
        if (q.kind === 'banana') q.life = 0;
        else {
          if (q.kind === 'taco') this.explode(q);
          return false;
        }
      }
      const w = WEAPONS[q.kind];
      const dir = Math.atan2(q.vy, q.vx);
      for (const e of this.enemies) {
        if (e.dead || q.hit.has(e) || dist(q.x, q.y, e.x, e.y) > q.r + e.r) continue;
        if (q.kind === 'taco') {
          this.explode(q);
          return false;
        }
        q.hit.add(e);
        this.hurtEnemy(e, q.dmg, dir, w.knock, q.crit);
        if (q.kind === 'plunger') return false;
      }
      for (const r of this.resources) {
        if (r.dead || q.hit.has(r) || dist(q.x, q.y, r.x, r.y) > q.r + hitR(r)) continue;
        if (q.kind === 'taco') {
          this.explode(q);
          return false;
        }
        q.hit.add(r);
        this.hurtResource(r, q.dmg, q.crit);
        if (q.kind === 'plunger') return false;
      }
      return true;
    });
  }

  private explode(q: Projectile) {
    sfx.boom();
    this.shake = Math.max(this.shake, 7);
    this.burst(q.x, q.y, '#ffb02e', 18, 260, 100);
    this.burst(q.x, q.y, '#7ed957', 8, 200);
    this.waves.push({ x: q.x, y: q.y, r: 10, max: 80, dmg: 0, hit: true, color: '#ffb02e' });
    for (const e of this.enemies) {
      if (!e.dead && dist(q.x, q.y, e.x, e.y) < 80 + e.r) this.hurtEnemy(e, q.dmg, Math.atan2(e.y - q.y, e.x - q.x), WEAPONS.taco.knock, q.crit);
    }
    for (const r of this.resources) if (!r.dead && dist(q.x, q.y, r.x, r.y) < 80 + r.r) this.hurtResource(r, q.dmg, q.crit);
    this.ring(q.x, q.y, 90, '#ffb02e', 0.4);
  }

  private updateWaves(dt: number) {
    const p = this.player;
    this.waves = this.waves.filter((w) => {
      w.r += 420 * dt;
      if (!w.hit && dist(w.x, w.y, p.x, p.y) < w.r + PLAYER_R) {
        w.hit = true;
        this.hurtPlayer(w.dmg, Math.atan2(p.y - w.y, p.x - w.x));
      }
      return w.r < w.max;
    });
  }

  private updateOrbs(dt: number) {
    const p = this.player;
    this.orbs = this.orbs.filter((o) => {
      o.age += dt;
      if (o.age < o.delay) return true;
      o.ox = o.x;
      o.oy = o.y - 14;
      const t = o.age - o.delay;
      if (t < 0.32) {
        // burst out and slow down
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        const f = Math.exp(-5 * dt);
        o.vx *= f;
        o.vy *= f;
        return true;
      }
      // then get sucked into the hero, faster and faster
      const dx = p.x - o.x;
      const dy = p.y - 14 - o.y;
      const d = Math.hypot(dx, dy);
      const sp = 260 + (t - 0.32) * 1500;
      if (d < 20 || d < sp * dt) {
        this.pulse = Math.max(this.pulse, 0.6);
        sfx.pickup(this.pickupN++ % 8, o.rare);
        if (o.last) {
          const stack = this.floaters.filter((f) => f.size >= 20 && f.life > 0.5 && !f.crit).length;
          this.floaters.push({ x: p.x, y: p.y - 62 - stack * 26, text: o.text, color: o.textColor, life: 1.5, size: o.rare ? 26 : 20, crit: o.rare });
          this.pickupN = 0;
        }
        return false;
      }
      o.x += (dx / d) * sp * dt;
      o.y += (dy / d) * sp * dt;
      return true;
    });
  }

  private updateEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 30);
    this.particles = this.particles.filter((q) => {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += q.grav * dt;
      return q.life > 0;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.age = (f.age ?? 0) + dt;
      f.y -= (f.crit ? 46 : 34) * dt;
      return f.life > 0;
    });
    this.fx = this.fx.filter((f) => ((f.life -= dt), f.life > 0));
    this.updateOrbs(dt);
  }
}
