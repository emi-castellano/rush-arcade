import { muted, play, stopAll, unlockAudio, volume, type PlayOptions, type Name as SoundName } from 'plinkfx';
import { synth } from '../../lib/synth';
import { getMusicMuted, setMusicMuted } from '../../lib/storage';
import type { WeaponId } from './config';

// Sound effects come from plinkfx: 274 game sounds released under CC0 (public domain), so they are free to
// use commercially with no credit. The synth below is only used for the background music.
const semi = (n: number) => Math.pow(2, n / 12);
const scale = [0, 2, 4, 7, 9, 12];
const sound = (name: SoundName, o: PlayOptions = {}) => void play(name, o);

const SWING: Record<WeaponId, () => void> = {
  chicken: () => sound('swing', { rate: 1.5, volume: 0.35 }),
  pan: () => sound('swing', { rate: 0.8, volume: 0.45 }),
  baguette: () => sound('whoosh', { rate: 1.1, volume: 0.4 }),
  banana: () => sound('whoosh', { rate: 1.5, volume: 0.35 }),
  trout: () => sound('swing', { rate: 0.95, volume: 0.4 }),
  plunger: () => sound('bow-twang', { volume: 0.5 }),
  hammer: () => sound('swing', { rate: 0.6, volume: 0.55 }),
  disco: () => sound('sword-draw', { rate: 1.3, volume: 0.4 }),
  taco: () => sound('grenade-launch', { volume: 0.55 }),
};
const STEP: SoundName[] = ['step-grass', 'step-sand', 'step-snow', 'step-gravel'];

export const sfx = {
  init: () => { synth.init(); synth.wet = 0.2; unlockAudio(); volume(0.85); music.resume(); },
  leave: () => { synth.wet = 0; stopAll(); },
  get muted() { return synth.muted; },
  setMuted: (m: boolean) => { synth.setMuted(m); muted(m); },

  swing: (w: WeaponId) => SWING[w](),
  step: (area = 0) => sound(STEP[area] ?? 'step-grass', { volume: 0.28, cooldown: 0.12 }),
  chop: () => sound('axe-chop', { volume: 0.7 }),
  mine: () => sound('pickaxe-mine', { volume: 0.7 }),
  treeFall: () => sound('tree-fall', { volume: 0.8 }),
  rockBreak: () => sound('rock-crumble', { volume: 0.8 }),
  hit: (crit = false) => (crit ? sound('crit', { volume: 0.8 }) : sound('hit', { volume: 0.65, rate: 0.9 + Math.random() * 0.2 })),
  pickup: (i: number, rare = false) => sound(rare ? 'gem' : 'xp-orb', { rate: semi(scale[i % scale.length]), volume: 0.45, cooldown: 0.02 }),
  quest: () => sound('achievement', { volume: 0.7 }),
  treasure: () => sound('loot-rare', { volume: 0.8 }),
  jackpot: () => { sound('jackpot', { volume: 0.85 }); sound('coin-bag', { volume: 0.7, delay: 0.25 }); },
  heal: () => sound('heal', { volume: 0.6 }),
  heartbeat: () => sound('heartbeat', { volume: 0.7 }),
  combo: (tier: number) => sound('combo-chain', { rate: semi(Math.min(12, tier * 3)), volume: 0.6 }),
  bong: () => sound('metal-clang', { volume: 0.75 }),
  squeak: () => sound('pop', { rate: 1.6, volume: 0.5 }),
  splat: () => sound('squish', { volume: 0.7 }),
  boom: () => sound('explosion-small', { volume: 0.85 }),
  hurt: () => sound('hurt', { volume: 0.8 }),
  enemyAlert: () => sound('radar-ping', { volume: 0.4 }),
  enemySwing: () => sound('whoosh', { rate: 1.3, volume: 0.35 }),
  enemyShoot: () => sound('zap', { volume: 0.45 }),
  enemyDie: () => sound('enemy-die', { volume: 0.75 }),
  reward: () => sound('pickup', { volume: 0.6 }),
  rare: () => sound('loot-rare', { volume: 0.7 }),
  newWeapon: () => sound('equip', { volume: 0.75 }),
  upgrade: () => sound('level-up', { volume: 0.8 }),
  bossRoar: () => sound('roar', { volume: 0.9 }),
  slam: () => sound('explosion-big', { volume: 0.85 }),
  unlock: () => sound('unlock', { volume: 0.85 }),
  die: () => sound('game-over', { volume: 0.8 }),
  respawn: () => sound('teleport', { volume: 0.7 }),
  select: () => sound('click-soft', { volume: 0.6 }),
  nope: () => sound('deny', { volume: 0.6 }),
};

// ---------------------------------------------------------------- music
//
// A small look-ahead step sequencer with real structure: 8-bar form, pad / bass / arp / lead / drum
// layers, a tempo-synced delay and the shared reverb. Layers fade in and out with the action
// (exploring → fighting → boss) so the score reacts to how you play.

type Note = number | null;
const _ = null;
export type ThemeId = 0 | 1 | 2 | 3 | 'boss';

interface Track {
  bpm: number;
  swing: number;
  root: number;
  /** Four chords (semitones from root, minor?, add7?) – played twice per 8-bar form. */
  chords: [number, boolean, boolean][];
  /** Four bars of 16th steps (semitones above root). */
  melody: Note[];
  lead: 'pluck' | 'bell' | 'saw' | 'square' | 'flute';
  /** Bass 16-step pattern: 1 root, 2 octave, 3 fifth. */
  bass: number[];
  arp: Note[];
  kick: number[];
  snare: number[];
  hat: number[];
  perc: number[];
  pad: OscillatorType;
  padCut: number;
  /** Bass timbre. */
  bassWave: OscillatorType;
}

const R = (...n: number[]) => n;

const TRACKS: Record<string, Track> = {
  // Giggle Meadow: a lazy pastoral waltz-in-four, soft flute over warm triangles (F major)
  0: {
    bpm: 92, swing: 0.16, root: 53, lead: 'flute', pad: 'sine', padCut: 1100, bassWave: 'triangle',
    chords: [[0, false, false], [9, true, false], [5, false, false], [7, false, true]],
    melody: [
      16, _, _, 19, _, _, 21, _, 19, _, _, 16, _, _, 12, _,
      21, _, _, 17, _, 16, _, _, 14, _, 16, _, 17, _, _, _,
      17, _, 21, _, 24, _, _, 21, 19, _, 17, _, _, _, 16, _,
      19, _, 23, _, 19, _, 16, _, 14, _, 16, 19, _, _, _, _,
    ],
    bass: R(1, 0, 0, 0, 0, 0, 3, 0, 2, 0, 0, 0, 3, 0, 0, 0),
    arp: [0, _, 2, _, 1, _, 2, _, 0, _, 2, _, 3, _, 2, _],
    kick: R(1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1),
    hat: R(0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0),
    perc: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
  },
  // Sizzle Sands: an oud-like pluck winding through a Hijaz scale over hand drums (D)
  1: {
    bpm: 108, swing: 0.04, root: 50, lead: 'pluck', pad: 'triangle', padCut: 800, bassWave: 'triangle',
    chords: [[0, true, false], [-2, false, false], [-4, false, false], [7, false, true]],
    melody: [
      12, _, 13, _, 16, 13, 12, _, 17, _, 16, _, 13, _, 12, _,
      22, _, 19, _, 17, _, 16, _, 13, _, 12, _, 10, _, _, _,
      17, _, 20, _, 19, 17, _, 16, 13, _, 12, _, 13, 16, _, _,
      19, 17, 16, _, 13, _, 12, _, 13, _, 16, _, 12, _, _, _,
    ],
    bass: R(1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 3, 0, 0, 2, 0),
    arp: [0, 2, _, 1, _, 2, 3, _, 0, _, 2, 1, _, 3, _, _],
    kick: R(1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    hat: R(1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0),
    perc: R(0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1),
  },
  // Brrr Peaks: slow, glittering music-box bells in a Lydian haze (A)
  2: {
    bpm: 76, swing: 0, root: 57, lead: 'bell', pad: 'sine', padCut: 2400, bassWave: 'sine',
    chords: [[0, false, true], [2, false, false], [9, true, false], [7, false, false]],
    melody: [
      16, _, _, _, 19, _, 23, _, 21, _, _, _, 19, _, 16, _,
      18, _, _, 21, _, _, 25, _, 24, _, _, _, 21, _, _, _,
      16, _, 19, _, 21, _, _, 24, 23, _, 21, _, _, _, 19, _,
      19, _, _, 23, _, _, 26, _, 23, _, 19, _, 16, _, _, _,
    ],
    bass: R(1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0),
    arp: [0, _, 2, _, 3, _, 2, _, 1, _, 2, _, 3, _, 1, _],
    kick: R(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    hat: R(0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0),
    perc: R(0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
  },
  // Mount Ouchie: taiko-style war drums and a stabbing square lead (C phrygian)
  3: {
    bpm: 132, swing: 0, root: 48, lead: 'square', pad: 'sawtooth', padCut: 600, bassWave: 'sawtooth',
    chords: [[0, true, false], [1, false, false], [0, true, false], [-2, false, false]],
    melody: [
      12, _, 12, _, 15, _, 12, 13, 12, _, _, _, 10, _, 12, _,
      13, _, 13, _, 17, _, 13, 15, 13, _, _, _, 12, _, 10, _,
      12, 12, _, 15, _, 17, _, 19, _, 17, 15, _, 12, _, _, _,
      10, _, 13, _, 17, _, 20, _, 19, 17, 15, 13, 12, _, _, _,
    ],
    bass: R(1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 3, 0, 2, 0),
    arp: [0, _, 2, _, 0, _, 2, _, 1, _, 3, _, 1, _, 3, _],
    kick: R(1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1),
    hat: R(0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1),
    perc: R(1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0),
  },
  // boss: a pounding minor-key march (A minor, i VI VII V)
  boss: {
    bpm: 156, swing: 0, root: 45, lead: 'saw', pad: 'sawtooth', padCut: 1000, bassWave: 'sawtooth',
    chords: [[0, true, false], [-4, false, false], [-2, false, false], [7, false, true]],
    melody: [
      24, _, 24, 27, _, 24, _, 31, _, 30, _, 27, _, 24, _, _,
      24, _, 24, 26, _, 24, _, 29, _, 28, _, 24, _, 21, _, _,
      26, _, 26, 29, _, 26, _, 33, _, 31, _, 29, _, 26, _, _,
      28, _, 31, _, 35, _, 31, _, 34, 31, 28, _, 31, _, 28, _,
    ],
    bass: R(1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 3, 2),
    arp: [0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1, 3],
    kick: R(1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1),
    hat: R(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1),
    perc: R(0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0),
  },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface NoteOpts {
  attack?: number;
  cutoff?: number;
  cutoffEnd?: number;
  detune?: number;
  bus: AudioNode;
  q?: number;
}

class Music {
  muted = getMusicMuted();
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private buses!: { lead: GainNode; arp: GainNode; pad: GainNode; bass: GainNode; drums: GainNode; delay: GainNode };
  private timer = 0;
  private step = 0;
  private next = 0;
  private theme: ThemeId = 0;
  private intensity = 0;
  private level = 0.5;
  private dl: DelayNode | null = null;

  setTheme(t: ThemeId) {
    if (t === this.theme) return;
    this.theme = t;
    this.step = 0;
    this.syncDelay();
  }

  /** Echo repeats on a dotted eighth, locked to the track's tempo. */
  private syncDelay() {
    if (this.dl) this.dl.delayTime.value = (60 / TRACKS[this.theme].bpm) * 0.75;
  }

  /** 0 = exploring, 1 = fighting, 2 = boss / hype. */
  setIntensity(i: number) {
    if (i === this.intensity) return;
    this.intensity = i;
    this.applyLayers();
  }

  /** Quick dip (boss kill, death) before the music swells back. */
  duck(seconds: number) {
    const ctx = synth.ctx;
    if (!ctx || !this.out || this.muted) return;
    const t = ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(this.level * 0.12, t, 0.03);
    this.out.gain.setTargetAtTime(this.level, t + seconds, 0.5);
  }

  private applyLayers() {
    const ctx = synth.ctx;
    if (!ctx || !this.buses) return;
    const i = this.intensity;
    const t = ctx.currentTime;
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.35);
    set(this.buses.pad, 0.9);
    set(this.buses.bass, i === 0 ? 0.7 : 0.95);
    set(this.buses.arp, i === 0 ? 0.75 : 1);
    set(this.buses.lead, i === 0 ? 0.55 : 1);
    set(this.buses.drums, i === 0 ? 0.28 : i === 1 ? 0.85 : 1.1);
  }

  start() {
    const ctx = synth.ctx;
    if (!ctx || this.timer) return;
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const mk = () => {
        const g = ctx.createGain();
        g.connect(this.out!);
        return g;
      };
      // tempo-synced echo for lead + arp
      const delay = ctx.createGain();
      const dl = ctx.createDelay(1);
      const fb = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      fb.gain.value = 0.34;
      delay.connect(dl);
      dl.connect(lp).connect(fb).connect(dl);
      lp.connect(this.out);
      this.dl = dl;
      this.syncDelay();
      this.buses = { lead: mk(), arp: mk(), pad: mk(), bass: mk(), drums: mk(), delay };
      for (const k of ['lead', 'arp'] as const) {
        const s = ctx.createGain();
        s.gain.value = k === 'lead' ? 0.3 : 0.4;
        this.buses[k].connect(s).connect(delay);
      }
      // shared room reverb
      if (synth.sendBus) for (const k of ['lead', 'arp', 'pad'] as const) {
        const s = ctx.createGain();
        s.gain.value = k === 'pad' ? 0.5 : 0.35;
        this.buses[k].connect(s).connect(synth.sendBus);
      }
      this.applyLayers();
    }
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.value = this.muted ? 0 : this.level;
    this.next = ctx.currentTime + 0.05;
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  stop() {
    window.clearInterval(this.timer);
    this.timer = 0;
    if (this.out && synth.ctx) this.out.gain.setTargetAtTime(0, synth.ctx.currentTime, 0.05);
  }

  resume() {
    if (synth.ctx?.state === 'suspended') void synth.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    setMusicMuted(m);
    if (this.out) this.out.gain.value = m ? 0 : this.level;
  }

  private schedule() {
    const ctx = synth.ctx;
    if (!ctx) return;
    // after a background tab, skip ahead instead of dumping a pile of late notes
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.18) {
      const tr = TRACKS[this.theme];
      const len = 60 / tr.bpm / 4;
      const swing = this.step % 2 ? tr.swing * len : 0;
      if (!this.muted) this.playStep(tr, this.step % 128, this.next + swing, len);
      this.step++;
      this.next += len;
    }
  }

  private playStep(tr: Track, s: number, t: number, len: number) {
    const bar = Math.floor(s / 16);
    const beat = s % 16;
    const [chord, minor, seventh] = tr.chords[bar % 4];
    const second = bar >= 4; // B section
    const tones = [0, minor ? 3 : 4, 7, seventh ? (minor ? 10 : 11) : 12];
    const hot = this.intensity > 0;

    // --- pad: one slow chord per bar
    if (beat === 0) {
      for (const [i, iv] of tones.entries()) {
        this.note(tr.pad, midi(tr.root - 12 + chord + iv), t, len * 16.5, 0.05, { bus: this.buses.pad, attack: 0.35, cutoff: tr.padCut * (second ? 1.4 : 1), detune: i % 2 ? 7 : -7 });
      }
    }

    // --- bass
    const b = tr.bass[beat];
    if (b) {
      const f = midi(tr.root - 24 + chord + (b === 3 ? 7 : b === 2 ? 12 : 0));
      this.note(tr.bassWave, f, t, len * (b === 1 ? 2.4 : 1.6), tr.bassWave === 'sine' ? 0.42 : 0.2, { bus: this.buses.bass, cutoff: 650, cutoffEnd: 220, attack: 0.004 });
      this.note('sine', f, t, len * 2, 0.22, { bus: this.buses.bass });
    }

    // --- arp (plucked chord tones)
    const ai = tr.arp[beat];
    if (ai !== null) {
      const oct = second && beat % 4 === 2 ? 24 : 12;
      this.note(tr.lead === 'bell' ? 'sine' : 'triangle', midi(tr.root + chord + tones[ai] + oct), t, len * 2.2, 0.09, { bus: this.buses.arp, cutoff: 3200, cutoffEnd: 900, attack: 0.002 });
    }

    // --- lead melody
    const m = tr.melody[s % 64];
    if (m !== null && (hot || beat % 2 === 0 || this.intensity === 0)) this.lead(tr, midi(tr.root + m + (second ? 12 : 0)), t, len);

    // --- drums
    const dr = this.buses.drums;
    if (tr.kick[beat]) this.kick(t, hot ? 0.55 : 0.32, dr);
    if (hot && tr.snare[beat]) this.snare(t, 0.34, dr);
    if (this.theme === 'boss' && beat === 0 && bar % 2 === 0) this.stab(tr, chord, minor, t, len);
    if (tr.hat[beat]) this.hat(t, beat % 4 === 2 ? 0.09 : 0.035, 0.05 + (hot ? 0.04 : 0), beat % 4 === 2 ? 7500 : 9000, dr);
    if (tr.perc[beat] && (hot || this.theme === 1)) this.tom(t, midi(tr.root - 12 + (beat % 3) * 3), 0.2, dr);
    if (hot && second && beat === 15) this.hat(t, 0.16, 0.1, 6500, dr); // open hat into the next bar
  }

  private lead(tr: Track, f: number, t: number, len: number) {
    const bus = this.buses.lead;
    switch (tr.lead) {
      case 'pluck':
        this.note('triangle', f, t, len * 2.4, 0.2, { bus, cutoff: 4200, cutoffEnd: 1000, attack: 0.003 });
        this.note('sine', f * 2, t, len * 1.2, 0.06, { bus });
        break;
      case 'bell':
        this.note('sine', f, t, len * 6, 0.2, { bus, attack: 0.004 });
        this.note('sine', f * 2.76, t, len * 3, 0.06, { bus });
        this.note('sine', f * 5.4, t, len * 1.5, 0.025, { bus });
        break;
      case 'flute':
        this.note('triangle', f, t, len * 2.8, 0.2, { bus, attack: 0.03, cutoff: 2600, detune: 5 });
        this.note('sine', f * 2, t, len * 2, 0.05, { bus, attack: 0.05 });
        break;
      case 'saw':
        this.note('sawtooth', f, t, len * 2, 0.09, { bus, cutoff: 3000, cutoffEnd: 900, detune: 9, attack: 0.004 });
        this.note('square', f / 2, t, len * 2, 0.07, { bus, cutoff: 1200 });
        break;
      case 'square':
        this.note('square', f, t, len * 2, 0.08, { bus, cutoff: 3400, cutoffEnd: 1400, attack: 0.003 });
        this.note('sawtooth', f * 1.006, t, len * 2, 0.06, { bus, cutoff: 2800 });
        break;
    }
  }

  private stab(tr: Track, chord: number, minor: boolean, t: number, len: number) {
    for (const iv of [0, minor ? 3 : 4, 7, 12]) this.note('sawtooth', midi(tr.root + chord + iv), t, len * 3, 0.07, { bus: this.buses.lead, cutoff: 2400, cutoffEnd: 600, attack: 0.002 });
  }

  /** One synth voice: oscillator → low-pass (with a sweep) → envelope → bus. */
  private note(type: OscillatorType, f: number, t: number, dur: number, vol: number, o: NoteOpts) {
    const ctx = synth.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = f;
    if (o.detune) osc.detune.value = o.detune;
    let node: AudioNode = osc;
    if (o.cutoff) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = o.q ?? 0.7;
      lp.frequency.setValueAtTime(o.cutoff, t);
      if (o.cutoffEnd) lp.frequency.exponentialRampToValueAtTime(o.cutoffEnd, t + dur);
      osc.connect(lp);
      node = lp;
    }
    const a = o.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g).connect(o.bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private kick(t: number, vol: number, bus: AudioNode) {
    const ctx = synth.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.22);
    this.hat(t, 0.012, vol * 0.2, 3000, bus); // click
  }

  private snare(t: number, vol: number, bus: AudioNode) {
    this.hat(t, 0.16, vol * 0.7, 1800, bus);
    this.note('triangle', 190, t, 0.1, vol * 0.45, { bus, attack: 0.001 });
  }

  private tom(t: number, f: number, vol: number, bus: AudioNode) {
    const ctx = synth.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.25);
  }

  private hat(t: number, dur: number, vol: number, freq: number, bus: AudioNode) {
    const ctx = synth.ctx!;
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.3);
    s.stop(t + dur + 0.01);
  }
}

export const music = new Music();
