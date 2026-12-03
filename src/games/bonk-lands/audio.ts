import { synth } from '../../lib/synth';
import { getMusicMuted, setMusicMuted } from '../../lib/storage';
import type { WeaponId } from './config';

const jitter = (f: number) => f * (0.92 + Math.random() * 0.16);

const SWING: Record<WeaponId, () => void> = {
  chicken: () => {
    synth.tone('sawtooth', jitter(900), 0.13, 0.07, 1500);
    synth.tone('square', jitter(1500), 0.09, 0.03, 800, 0.08);
  },
  pan: () => synth.burst(0.14, 0.16, 700, 1.2, 0, 'bandpass', 300),
  baguette: () => synth.burst(0.11, 0.16, 1500, 1.4, 0, 'bandpass', 600),
  banana: () => { synth.tone('triangle', 420, 0.25, 0.12, 900); synth.tone('triangle', 900, 0.25, 0.08, 420, 0.22); },
  trout: () => { synth.burst(0.16, 0.2, 900, 0.8, 0, 'lowpass', 300); synth.tone('sine', 180, 0.12, 0.1, 90); },
  plunger: () => { synth.tone('sine', 160, 0.12, 0.3, 620); synth.burst(0.08, 0.18, 1800, 1.5); },
  hammer: () => { synth.burst(0.2, 0.2, 500, 1, 0, 'bandpass', 200); synth.tone('square', 300, 0.18, 0.06, 900); },
  disco: () => { synth.tone('sawtooth', jitter(520), 0.12, 0.08, 1200); synth.tone('sine', jitter(1040), 0.1, 0.06, 2000); },
  taco: () => { synth.burst(0.3, 0.45, 800, 0.7, 0, 'lowpass', 120); synth.tone('sine', 150, 0.22, 0.25, 50); },
};

export const sfx = {
  init: () => { synth.init(); music.resume(); },
  get muted() { return synth.muted; },
  setMuted: (m: boolean) => synth.setMuted(m),

  swing: (w: WeaponId) => SWING[w](),
  step: () => synth.burst(0.035, 0.06, 500 + Math.random() * 350, 2),
  chop: () => {
    synth.burst(0.08, 0.35, jitter(900), 3);
    synth.tone('triangle', jitter(230), 0.1, 0.28, 110);
  },
  mine: () => {
    synth.tone('square', jitter(1750), 0.06, 0.09, 1200);
    synth.tone('triangle', jitter(2600), 0.12, 0.08);
    synth.burst(0.07, 0.28, 2600, 2);
  },
  treeFall: () => {
    synth.tone('sawtooth', 190, 0.4, 0.08, 70);
    synth.burst(0.35, 0.3, 700, 0.8, 0.18, 'lowpass', 120);
    synth.burst(0.25, 0.12, 4000, 1, 0.05);
  },
  rockBreak: () => {
    synth.burst(0.35, 0.55, 1400, 0.7, 0, 'lowpass', 100);
    [0.07, 0.13, 0.2].forEach((d) => synth.burst(0.05, 0.2, jitter(1900), 3, d));
  },
  hit: () => {
    synth.burst(0.07, 0.4, jitter(1100), 1.2);
    synth.tone('sine', jitter(190), 0.1, 0.3, 70);
  },
  bong: () => {
    synth.tone('triangle', 392, 0.45, 0.28, 380);
    synth.tone('sine', 1013, 0.35, 0.12, 990);
    synth.burst(0.05, 0.3, 1200, 1);
  },
  squeak: () => synth.tone('square', jitter(1100), 0.12, 0.08, 1900),
  splat: () => synth.burst(0.14, 0.35, 700, 1, 0, 'lowpass', 150),
  boom: () => {
    synth.burst(0.45, 0.55, 1100, 0.6, 0, 'lowpass', 70);
    synth.tone('sine', 100, 0.45, 0.35, 30);
  },
  hurt: () => {
    synth.tone('sawtooth', jitter(340), 0.16, 0.14, 180);
    synth.tone('square', jitter(260), 0.12, 0.07, 140, 0.05);
  },
  enemyAlert: () => { synth.tone('square', 300, 0.08, 0.08, 460); synth.tone('square', 460, 0.1, 0.08, 620, 0.08); },
  enemySwing: () => synth.burst(0.1, 0.12, 600, 1, 0, 'bandpass', 250),
  enemyShoot: () => synth.tone('triangle', 500, 0.14, 0.1, 220),
  enemyDie: () => {
    synth.tone('square', jitter(600), 0.25, 0.1, 120);
    synth.burst(0.18, 0.2, 1500, 1, 0.06, 'lowpass', 300);
  },
  reward: () => [660, 880, 1320].forEach((f, i) => synth.tone('triangle', f, 0.14, 0.14, undefined, i * 0.06)),
  rare: () => [660, 880, 1100, 1320, 1760].forEach((f, i) => synth.tone('square', f, 0.14, 0.08, undefined, i * 0.055)),
  newWeapon: () => [523, 659, 784, 1047].forEach((f, i) => synth.tone('square', f, 0.24, 0.12, undefined, i * 0.11)),
  upgrade: () => { synth.tone('sawtooth', 220, 0.4, 0.09, 1320); [1047, 1319, 1568].forEach((f) => synth.tone('triangle', f, 0.4, 0.1, undefined, 0.38)); },
  bossRoar: () => {
    synth.tone('sawtooth', 130, 0.9, 0.22, 55);
    synth.tone('sawtooth', 137, 0.9, 0.18, 58);
    synth.burst(0.8, 0.3, 600, 0.8, 0, 'lowpass', 150);
  },
  slam: () => { synth.burst(0.5, 0.6, 500, 0.7, 0, 'lowpass', 50); synth.tone('sine', 80, 0.5, 0.45, 28); },
  unlock: () => {
    synth.burst(1.1, 0.35, 300, 1, 0, 'lowpass', 80);
    [392, 523, 659, 784, 1047].forEach((f, i) => synth.tone('square', f, 0.3, 0.12, undefined, 0.3 + i * 0.13));
  },
  die: () => [440, 349, 277, 196].forEach((f, i) => synth.tone('sawtooth', f, 0.35, 0.15, f * 0.85, i * 0.2)),
  respawn: () => { synth.tone('sine', 300, 0.5, 0.15, 1200); synth.tone('triangle', 600, 0.6, 0.08, 1800, 0.1); },
  select: () => synth.tone('triangle', 880, 0.06, 0.14, 1100),
  nope: () => synth.tone('square', 170, 0.16, 0.1, 110),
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
