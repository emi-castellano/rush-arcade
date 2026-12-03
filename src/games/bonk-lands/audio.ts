import { synth } from '../../lib/synth';
import { getMusicMuted, setMusicMuted } from '../../lib/storage';
import type { WeaponId } from './config';

const jitter = (f: number) => f * (0.95 + Math.random() * 0.1);
const T = synth.tone.bind(synth);
const N = synth.burst.bind(synth);
/** Soft pitched "pop": sine body + a quiet harmonic, so hits feel round rather than buzzy. */
const pop = (f: number, vol = 0.22, dur = 0.12) => {
  T('sine', f, dur, vol, f * 0.55);
  T('triangle', f * 2, dur * 0.6, vol * 0.25, f);
};
const scale = [0, 2, 4, 7, 9, 12];

const SWING: Record<WeaponId, () => void> = {
  chicken: () => { T('triangle', jitter(700), 0.1, 0.07, 1300); T('sine', jitter(1400), 0.06, 0.03, 900, 0.05); },
  pan: () => { N(0.12, 0.1, 600, 1, 0, 'lowpass', 250); T('sine', 130, 0.1, 0.1, 80); },
  baguette: () => N(0.13, 0.1, 1800, 0.8, 0, 'bandpass', 700),
  banana: () => { T('sine', 400, 0.22, 0.07, 800); T('sine', 800, 0.22, 0.05, 400, 0.2); },
  trout: () => { N(0.14, 0.12, 800, 0.7, 0, 'lowpass', 250); T('sine', 170, 0.1, 0.08, 90); },
  plunger: () => { T('sine', 200, 0.1, 0.16, 520); N(0.05, 0.08, 2200, 1); },
  hammer: () => { N(0.18, 0.12, 500, 0.8, 0, 'lowpass', 160); T('sine', 110, 0.16, 0.14, 55); },
  disco: () => { T('triangle', jitter(660), 0.12, 0.06, 1400); T('sine', jitter(1320), 0.14, 0.04, 2200); },
  taco: () => { N(0.25, 0.25, 700, 0.6, 0, 'lowpass', 120); T('sine', 140, 0.2, 0.2, 50); },
};

export const sfx = {
  init: () => { synth.init(); synth.wet = 0.2; music.resume(); },
  leave: () => { synth.wet = 0; },
  get muted() { return synth.muted; },
  setMuted: (m: boolean) => synth.setMuted(m),

  swing: (w: WeaponId) => SWING[w](),
  step: () => N(0.04, 0.025, 380 + Math.random() * 200, 0.8, 0, 'lowpass', 200),
  chop: () => {
    N(0.06, 0.18, jitter(1100), 1.5, 0, 'bandpass', 500);
    T('sine', jitter(190), 0.12, 0.2, 90);
    T('triangle', jitter(380), 0.05, 0.06, 200);
  },
  mine: () => {
    T('sine', jitter(1500), 0.12, 0.09, 1100);
    T('sine', jitter(2250), 0.18, 0.05);
    N(0.04, 0.12, 3000, 2);
  },
  treeFall: () => {
    T('sine', 170, 0.45, 0.14, 55);
    N(0.4, 0.18, 900, 0.6, 0.12, 'lowpass', 150);
    [0, 0.05, 0.1].forEach((d) => N(0.06, 0.08, jitter(2500), 1, d));
  },
  rockBreak: () => {
    N(0.3, 0.3, 1500, 0.6, 0, 'lowpass', 120);
    T('sine', 90, 0.3, 0.22, 40);
    [0.06, 0.12, 0.19].forEach((d) => N(0.05, 0.1, jitter(2200), 2, d));
  },
  hit: (crit = false) => {
    N(0.06, 0.22, jitter(1200), 1, 0, 'lowpass', 500);
    pop(jitter(crit ? 300 : 240), crit ? 0.3 : 0.2, 0.1);
    if (crit) { T('triangle', 1568, 0.18, 0.1, 2400); T('sine', 2093, 0.3, 0.07, undefined, 0.04); }
  },
  pickup: (i: number, rare = false) => T(rare ? 'triangle' : 'sine', 880 * Math.pow(2, scale[i % scale.length] / 12), 0.12, 0.09, undefined, 0, 0.002),
  quest: () => [0, 4, 7, 12, 16].forEach((s, i) => { T('triangle', 523 * Math.pow(2, s / 12), 0.3, 0.12, undefined, i * 0.07); T('sine', 1046 * Math.pow(2, s / 12), 0.35, 0.05, undefined, i * 0.07); }),
  treasure: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => T('sine', 1568 * Math.pow(2, s / 12), 0.3, 0.07, undefined, i * 0.055)),
  jackpot: () => { for (let i = 0; i < 14; i++) T('triangle', 880 * Math.pow(2, scale[i % scale.length] / 12 + Math.floor(i / 6)), 0.16, 0.08, undefined, i * 0.045); N(0.4, 0.15, 5000, 1, 0.05); },
  heal: () => [0, 7, 12].forEach((s, i) => T('sine', 659 * Math.pow(2, s / 12), 0.5, 0.05, undefined, i * 0.09)),
  heartbeat: () => { T('sine', 70, 0.14, 0.3, 45); T('sine', 62, 0.16, 0.24, 40, 0.16); },
  combo: (tier: number) => [0, 4, 7, 12].slice(0, 2 + Math.min(2, tier)).forEach((s, i) => T('triangle', 523 * Math.pow(2, (s + tier) / 12), 0.28, 0.12, undefined, i * 0.07)),
  bong: () => {
    T('sine', 392, 0.5, 0.2, 385);
    T('sine', 1180, 0.4, 0.07, 1160);
    T('triangle', 196, 0.3, 0.1);
  },
  squeak: () => { T('sine', jitter(1300), 0.1, 0.07, 2100); T('sine', jitter(1950), 0.1, 0.03, 3000); },
  splat: () => N(0.16, 0.2, 800, 0.8, 0, 'lowpass', 180),
  boom: () => { N(0.5, 0.4, 1200, 0.5, 0, 'lowpass', 70); T('sine', 90, 0.5, 0.3, 28); },
  hurt: () => { T('triangle', jitter(300), 0.18, 0.14, 140); N(0.08, 0.14, 700, 1, 0, 'lowpass', 300); },
  enemyAlert: () => { T('triangle', 330, 0.09, 0.08, 480); T('triangle', 495, 0.12, 0.08, 660, 0.09); },
  enemySwing: () => N(0.1, 0.09, 700, 0.8, 0, 'bandpass', 300),
  enemyShoot: () => T('sine', 520, 0.15, 0.1, 230),
  enemyDie: () => {
    T('triangle', jitter(480), 0.28, 0.1, 110);
    T('sine', jitter(240), 0.3, 0.1, 60);
    N(0.14, 0.12, 1800, 0.8, 0.05, 'lowpass', 400);
  },
  reward: () => [0, 4, 7].forEach((s, i) => T('sine', 660 * Math.pow(2, s / 12), 0.2, 0.1, undefined, i * 0.06)),
  rare: () => [0, 4, 7, 12, 16].forEach((s, i) => {
    T('sine', 660 * Math.pow(2, s / 12), 0.25, 0.1, undefined, i * 0.06);
    T('triangle', 1320 * Math.pow(2, s / 12), 0.2, 0.03, undefined, i * 0.06);
  }),
  newWeapon: () => [0, 4, 7, 12].forEach((s, i) => {
    T('triangle', 523 * Math.pow(2, s / 12), 0.3, 0.1, undefined, i * 0.1);
    T('sine', 1046 * Math.pow(2, s / 12), 0.3, 0.04, undefined, i * 0.1);
  }),
  upgrade: () => {
    T('sine', 220, 0.4, 0.08, 1320);
    [0, 4, 7].forEach((s) => T('triangle', 1047 * Math.pow(2, s / 12), 0.4, 0.08, undefined, 0.38));
  },
  bossRoar: () => {
    T('sawtooth', 100, 0.9, 0.1, 50);
    T('sine', 70, 0.9, 0.2, 45);
    N(0.8, 0.2, 500, 0.7, 0, 'lowpass', 120);
  },
  slam: () => { N(0.5, 0.4, 500, 0.6, 0, 'lowpass', 50); T('sine', 80, 0.5, 0.35, 28); },
  unlock: () => {
    N(1, 0.2, 300, 1, 0, 'lowpass', 80);
    scale.forEach((s, i) => T('triangle', 392 * Math.pow(2, s / 12), 0.35, 0.1, undefined, 0.3 + i * 0.12));
  },
  die: () => [440, 349, 277, 196].forEach((f, i) => T('triangle', f, 0.4, 0.12, f * 0.9, i * 0.2)),
  respawn: () => { T('sine', 300, 0.5, 0.12, 1200); T('triangle', 600, 0.6, 0.06, 1800, 0.1); },
  select: () => { T('sine', 880, 0.06, 0.1, 1100); },
  nope: () => T('triangle', 170, 0.16, 0.1, 110),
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
  // sunny, bouncy, marimba-ish
  0: {
    bpm: 116, swing: 0.1, root: 60, lead: 'pluck', pad: 'triangle', padCut: 1400, bassWave: 'triangle',
    chords: [[0, false, false], [7, false, false], [9, true, false], [5, false, true]],
    melody: [
      16, _, 19, _, 24, _, 19, 16, 14, _, 16, _, 19, _, _, _,
      14, _, 19, _, 23, _, 19, 14, 11, _, 14, _, 19, _, _, _,
      12, _, 16, _, 21, _, 16, 12, 16, _, 19, 21, _, 19, _, _,
      17, _, 21, _, 24, _, 21, 17, 19, _, 17, 16, 14, _, 12, _,
    ],
    bass: R(1, 0, 0, 2, 0, 0, 3, 0, 1, 0, 0, 2, 0, 3, 0, 0),
    arp: [0, _, 1, _, 2, _, 1, _, 0, _, 1, _, 2, _, 3, _],
    kick: R(1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1),
    hat: R(1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0),
    perc: R(0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0),
  },
  // hot, hypnotic, phrygian-dominant, hand drums
  1: {
    bpm: 104, swing: 0.06, root: 57, lead: 'flute', pad: 'sawtooth', padCut: 900, bassWave: 'sawtooth',
    chords: [[0, false, false], [1, false, false], [0, false, false], [-2, true, false]],
    melody: [
      12, _, 13, 16, _, 13, 12, _, 19, _, 17, 16, _, _, 13, _,
      13, _, 17, 20, _, 17, 13, _, 20, _, 17, 16, 13, _, _, _,
      12, 16, 19, _, 24, _, 19, 16, 17, _, 16, 13, 12, _, _, _,
      10, _, 13, 17, _, 13, 10, _, 13, 12, 10, _, 12, _, _, _,
    ],
    bass: R(1, 0, 0, 1, 0, 0, 3, 0, 1, 0, 1, 0, 0, 2, 0, 0),
    arp: [0, 1, _, 2, 1, _, 0, _, 3, _, 2, 1, _, 2, _, _],
    kick: R(1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    hat: R(1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0),
    perc: R(0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1),
  },
  // slow, glassy, spacious
  2: {
    bpm: 88, swing: 0, root: 62, lead: 'bell', pad: 'sine', padCut: 2000, bassWave: 'sine',
    chords: [[0, true, true], [-4, false, false], [3, false, false], [-2, false, true]],
    melody: [
      19, _, _, 24, _, _, 22, _, 19, _, _, _, 15, _, 17, _,
      20, _, _, 24, _, _, 20, _, 15, _, _, _, 12, _, _, _,
      22, _, _, 27, _, _, 26, _, 22, _, _, _, 19, _, 22, _,
      22, _, 17, _, 14, _, 17, _, 22, _, _, _, 21, _, _, _,
    ],
    bass: R(1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 2, 0),
    arp: [0, _, 2, _, 1, _, 3, _, 2, _, 1, _, 2, _, 0, _],
    kick: R(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    snare: R(0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0),
    hat: R(0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0),
    perc: R(0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
  },
  // heavy and driving
  3: {
    bpm: 128, swing: 0, root: 52, lead: 'saw', pad: 'sawtooth', padCut: 700, bassWave: 'sawtooth',
    chords: [[0, true, false], [0, true, false], [-4, false, false], [-2, false, false]],
    melody: [
      12, _, 12, 15, _, 12, 18, _, 19, _, 18, 15, 12, _, _, _,
      24, _, 22, _, 19, 18, 15, _, 12, 15, 19, _, 18, _, _, _,
      20, _, 15, _, 20, 24, _, 20, 15, _, 20, _, 22, _, _, _,
      22, _, 17, _, 22, 26, _, 22, 23, _, 22, _, 19, _, _, _,
    ],
    bass: R(1, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1, 1, 0, 3, 0, 2),
    arp: [0, 2, 1, 2, 0, 2, 1, 3, 0, 2, 1, 2, 0, 3, 2, 1],
    kick: R(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    hat: R(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1),
    perc: R(0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0),
  },
  // boss: fast, epic, relentless
  boss: {
    bpm: 150, swing: 0, root: 50, lead: 'square', pad: 'sawtooth', padCut: 1200, bassWave: 'sawtooth',
    chords: [[0, true, false], [1, false, false], [0, true, false], [-2, false, false]],
    melody: [
      24, 24, _, 24, 27, _, 24, _, 31, _, 30, _, 27, _, 24, _,
      25, 25, _, 25, 29, _, 25, _, 32, _, 29, _, 25, _, _, _,
      24, 24, _, 24, 27, _, 31, _, 36, _, 31, _, 27, _, 31, _,
      22, _, 26, _, 29, _, 34, _, 32, 31, 29, 27, 26, 24, 23, _,
    ],
    bass: R(1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 3, 0, 2, 0),
    arp: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3],
    kick: R(1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0),
    snare: R(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1),
    hat: R(1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1),
    perc: R(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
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
