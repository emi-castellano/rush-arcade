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
  init: () => { synth.init(); music.resume(); },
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
  hit: () => { N(0.06, 0.22, jitter(1200), 1, 0, 'lowpass', 500); pop(jitter(240), 0.2, 0.1); },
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

type Note = number | null;
interface Track {
  bpm: number;
  root: number;
  /** Chord roots (semitones from root), one per bar, with minor flag. */
  chords: [number, boolean][];
  melody: Note[];
  lead: OscillatorType;
  drive: number;
}

const _ = null;
export type ThemeId = 0 | 1 | 2 | 3 | 'boss';

const TRACKS: Record<string, Track> = {
  0: {
    bpm: 112, root: 60, lead: 'triangle', drive: 1,
    chords: [[0, false], [7, false], [9, true], [5, false]],
    melody: [
      16, _, 19, _, 24, _, 19, 16, 14, _, 16, _, 19, _, _, _,
      14, _, 19, _, 23, _, 19, 14, 11, _, 14, _, 19, _, _, _,
      12, _, 16, _, 21, _, 16, 12, 16, _, 19, 21, _, 19, _, _,
      17, _, 21, _, 24, _, 21, 17, 19, _, 17, 16, 14, _, 12, _,
    ],
  },
  1: {
    bpm: 104, root: 57, lead: 'square', drive: 1,
    chords: [[0, false], [1, false], [0, false], [-2, true]],
    melody: [
      12, _, 13, 16, _, 13, 12, _, 19, _, 17, 16, _, _, 13, _,
      13, _, 17, 20, _, 17, 13, _, 20, _, 17, 16, 13, _, _, _,
      12, 16, 19, _, 24, _, 19, 16, 17, _, 16, 13, 12, _, _, _,
      10, _, 13, 17, _, 13, 10, _, 13, 12, 10, _, 12, _, _, _,
    ],
  },
  2: {
    bpm: 92, root: 62, lead: 'sine', drive: 0.5,
    chords: [[0, true], [-4, false], [3, false], [-2, false]],
    melody: [
      19, _, _, 24, _, _, 22, _, 19, _, _, _, 15, _, 17, _,
      20, _, _, 24, _, _, 20, _, 15, _, _, _, 12, _, _, _,
      22, _, _, 27, _, _, 26, _, 22, _, _, _, 19, _, 22, _,
      22, _, 17, _, 14, _, 17, _, 22, _, _, _, 21, _, _, _,
    ],
  },
  3: {
    bpm: 126, root: 52, lead: 'sawtooth', drive: 1.3,
    chords: [[0, true], [0, true], [-4, false], [-2, false]],
    melody: [
      12, _, 12, 15, _, 12, 18, _, 19, _, 18, 15, 12, _, _, _,
      24, _, 22, _, 19, 18, 15, _, 12, 15, 19, _, 18, _, _, _,
      20, _, 15, _, 20, 24, _, 20, 15, _, 20, _, 22, _, _, _,
      22, _, 17, _, 22, 26, _, 22, 23, _, 22, _, 19, _, _, _,
    ],
  },
  boss: {
    bpm: 152, root: 50, lead: 'square', drive: 1.6,
    chords: [[0, true], [1, false], [0, true], [-2, false]],
    melody: [
      24, 24, _, 24, 27, _, 24, _, 31, _, 30, _, 27, _, 24, _,
      25, 25, _, 25, 29, _, 25, _, 32, _, 29, _, 25, _, _, _,
      24, 24, _, 24, 27, _, 31, _, 36, _, 31, _, 27, _, 31, _,
      22, _, 26, _, 29, _, 34, _, 32, 31, 29, 27, 26, 24, 23, _,
    ],
  },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** Look-ahead step sequencer. Has its own gain so it can be muted apart from effects. */
class Music {
  muted = getMusicMuted();
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private step = 0;
  private next = 0;
  private theme: ThemeId = 0;

  setTheme(t: ThemeId) {
    if (t === this.theme) return;
    this.theme = t;
    this.step = 0;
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
    }
    this.out.gain.value = this.muted ? 0 : 0.32;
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
    if (this.out) this.out.gain.value = m ? 0 : 0.32;
  }

  private schedule() {
    const ctx = synth.ctx;
    if (!ctx) return;
    // after a background tab, skip ahead instead of dumping a pile of late notes
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.18) {
      const tr = TRACKS[this.theme];
      const len = 60 / tr.bpm / 4;
      if (!this.muted) this.playStep(tr, this.step % 64, this.next, len);
      this.step++;
      this.next += len;
    }
  }

  private playStep(tr: Track, s: number, t: number, len: number) {
    const [chord, minor] = tr.chords[Math.floor(s / 16)];
    const beat = s % 16;
    const note = tr.melody[s];
    if (note !== null) this.voice(tr.lead, midi(tr.root + note), t, len * 2.2, tr.lead === 'sine' || tr.lead === 'triangle' ? 0.22 : 0.09);
    // bouncing bass
    if (beat % 4 === 0) this.voice('triangle', midi(tr.root - 24 + chord + (beat % 8 === 4 ? 7 : 0)), t, len * 3, 0.38);
    // off-beat chord stabs
    if (beat % 4 === 2) for (const i of [0, minor ? 3 : 4, 7]) this.voice('triangle', midi(tr.root - 12 + chord + i), t, len * 1.4, 0.07);
    // drums
    if (beat === 0 || beat === 8 || (tr.drive > 1.2 && beat === 10)) this.kick(t, 0.45 * Math.min(1, tr.drive));
    if (beat === 4 || beat === 12) this.hat(t, 0.1, 0.16 * tr.drive, 1800);
    if (beat % 2 === 0) this.hat(t, 0.03, 0.05 * tr.drive, 7000);
  }

  private voice(type: OscillatorType, f: number, t: number, dur: number, vol: number) {
    const ctx = synth.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private kick(t: number, vol: number) {
    const ctx = synth.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + 0.16);
  }

  private hat(t: number, dur: number, vol: number, freq: number) {
    const ctx = synth.ctx!;
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t);
    s.stop(t + dur + 0.01);
  }
}

export const music = new Music();
