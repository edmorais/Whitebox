import type { EnvId } from '../core/types';
import { audio, rand, tone } from './engine';

/**
 * A living soundscape for each setting, built from looping noise, slow
 * modulation and occasional events (birds, crickets, cars, gulls). Day and
 * night cross-fade with the sun; indoors, engine.setIndoor() muffles it all.
 */

interface Layer { gain: GainNode; stop: () => void }

interface Scene {
  env: EnvId;
  out: GainNode;
  day: GainNode;
  night: GainNode;
  layers: Layer[];
  events: (dayK: number) => void;
}

type Recipe = {
  /** Wind: base level and how much it gusts. */
  wind: [number, number];
  windTone?: number;
  whistle?: number;
  waves?: number;
  rumble?: number;
  birds?: number;
  crickets?: number;
  cars?: number;
  gulls?: number;
  horns?: number;
};

const RECIPES: Record<EnvId, Recipe> = {
  meadow: { wind: [0.16, 0.12], windTone: 380, birds: 1, crickets: 1 },
  coast: { wind: [0.12, 0.1], windTone: 500, waves: 0.55, gulls: 0.5, crickets: 0.4 },
  desert: { wind: [0.2, 0.18], windTone: 700, crickets: 0.5 },
  alpine: { wind: [0.18, 0.16], windTone: 300, whistle: 0.06, birds: 0.25 },
  smallCity: { wind: [0.06, 0.04], windTone: 450, rumble: 0.18, cars: 0.6, birds: 0.6, crickets: 0.2 },
  bigCity: { wind: [0.06, 0.05], windTone: 500, rumble: 0.38, cars: 1, horns: 0.4 },
};

/** Noise through a filter, with its level and cutoff drifting slowly. */
function loop(dest: AudioNode, kind: 'pink' | 'brown' | 'white', type: BiquadFilterType, f: number, q: number, level: number, drift: number, rate: number, fDrift = 0): Layer {
  const g = audio()!;
  const { ctx } = g;
  const src = ctx.createBufferSource();
  src.buffer = g.noise[kind];
  src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = type; filt.frequency.value = f; filt.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = level;
  // Two slow LFOs at unrelated rates make gusts that never quite repeat.
  const lfos: OscillatorNode[] = [];
  for (const [r, depth] of [[rate, drift], [rate * 2.71, drift * 0.45]] as const) {
    if (!depth) continue;
    const o = ctx.createOscillator();
    o.frequency.value = r;
    const d = ctx.createGain();
    d.gain.value = depth;
    o.connect(d).connect(gain.gain);
    if (fDrift) { const fd = ctx.createGain(); fd.gain.value = fDrift; o.connect(fd).connect(filt.frequency); }
    o.start();
    lfos.push(o);
  }
  src.connect(filt).connect(gain).connect(dest);
  src.start(0, Math.random() * 3);
  return { gain, stop: () => { try { src.stop(); lfos.forEach((o) => o.stop()); } catch { /* already stopped */ } } };
}

function bird(dest: AudioNode) {
  const base = rand(2300, 3600);
  const notes = 2 + Math.floor(Math.random() * 5);
  for (let i = 0; i < notes; i++) {
    const at = i * rand(0.07, 0.13);
    tone(dest, { f: base * rand(0.9, 1.15), f2: base * rand(1.05, 1.5), at, dur: rand(0.04, 0.09), gain: rand(0.015, 0.035), attack: 0.01 });
  }
}

function crickets(dest: AudioNode) {
  const f = rand(4200, 4700);
  for (let i = 0; i < 3; i++) tone(dest, { f, at: i * 0.045, dur: 0.025, gain: 0.012, attack: 0.004 });
}

function car(dest: AudioNode, loud: number) {
  const g = audio()!;
  const { ctx } = g;
  const pan = ctx.createStereoPanner();
  const dir = Math.random() < 0.5 ? -1 : 1;
  const t = ctx.currentTime;
  const len = rand(2.5, 4.5);
  pan.pan.setValueAtTime(-0.9 * dir, t);
  pan.pan.linearRampToValueAtTime(0.9 * dir, t + len);
  pan.connect(dest);
  const src = ctx.createBufferSource();
  src.buffer = g.noise.pink;
  const filt = ctx.createBiquadFilter();
  filt.type = 'bandpass'; filt.Q.value = 0.9;
  filt.frequency.setValueAtTime(260, t);
  filt.frequency.linearRampToValueAtTime(620, t + len / 2);
  filt.frequency.linearRampToValueAtTime(240, t + len);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(0.09 * loud, t + len / 2);
  e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(filt).connect(e).connect(pan);
  src.start(t, Math.random() * 2);
  src.stop(t + len + 0.1);
}

function horn(dest: AudioNode) {
  const f = rand(330, 420);
  tone(dest, { f, dur: rand(0.15, 0.4), gain: 0.012, type: 'square', attack: 0.02 });
  tone(dest, { f: f * 1.26, dur: rand(0.15, 0.4), gain: 0.008, type: 'square', attack: 0.02 });
}

function gull(dest: AudioNode) {
  const n = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    tone(dest, { f: rand(1300, 1600), f2: rand(800, 950), at: i * 0.32, dur: 0.24, gain: 0.018, type: 'sawtooth', attack: 0.03 });
  }
}

function buildScene(env: EnvId, dest: AudioNode): Scene {
  const g = audio()!;
  const { ctx } = g;
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(dest);
  const day = ctx.createGain();
  const night = ctx.createGain();
  day.connect(out);
  night.connect(out);
  const r = RECIPES[env];
  const layers: Layer[] = [];
  layers.push(loop(out, 'brown', 'lowpass', r.windTone ?? 400, 0.7, r.wind[0], r.wind[1], 0.06, 160));
  if (r.whistle) layers.push(loop(out, 'pink', 'bandpass', 900, 14, r.whistle, r.whistle * 0.9, 0.05, 260));
  // Waves breathe in and out over about seven seconds.
  if (r.waves) layers.push(loop(out, 'brown', 'lowpass', 650, 0.6, r.waves * 0.6, r.waves * 0.5, 0.14, 420));
  if (r.rumble) layers.push(loop(day, 'brown', 'lowpass', 170, 0.7, r.rumble, r.rumble * 0.25, 0.03));
  if (r.rumble) layers.push(loop(night, 'brown', 'lowpass', 150, 0.7, r.rumble * 0.55, r.rumble * 0.15, 0.03));

  let next = { bird: 0, cricket: 0, car: 0, gull: 0, horn: 0 };
  const events = (dayK: number) => {
    const t = ctx.currentTime;
    if (r.birds && dayK > 0.4 && t > next.bird) { bird(day); next.bird = t + rand(2, 7) / r.birds; }
    if (r.crickets && dayK < 0.5 && t > next.cricket) { crickets(night); next.cricket = t + rand(0.25, 0.7) / r.crickets; }
    if (r.cars && t > next.car) { car(out, dayK > 0.3 ? 1 : 0.5); next.car = t + rand(2.5, 8) / r.cars; }
    if (r.gulls && dayK > 0.5 && t > next.gull) { gull(day); next.gull = t + rand(6, 16) / r.gulls; }
    if (r.horns && t > next.horn) { horn(day); next.horn = t + rand(10, 30) / r.horns; }
  };
  next = { bird: ctx.currentTime + rand(1, 3), cricket: 0, car: ctx.currentTime + 1, gull: ctx.currentTime + 4, horn: ctx.currentTime + 8 };
  return { env, out, day, night, layers, events };
}

export class Ambience {
  private cur: Scene | null = null;
  private old: Scene[] = [];

  /** Call every frame (cheap): keeps the right scene playing and balanced for the time of day. */
  update(env: EnvId, dayK: number) {
    const g = audio();
    if (!g || g.ctx.state !== 'running') return;
    const t = g.ctx.currentTime;
    if (!this.cur || this.cur.env !== env) {
      // Cross-fade to the new setting.
      if (this.cur) {
        const s = this.cur;
        s.out.gain.setTargetAtTime(0, t, 0.6);
        this.old.push(s);
        setTimeout(() => { s.layers.forEach((l) => l.stop()); s.out.disconnect(); this.old = this.old.filter((x) => x !== s); }, 4000);
      }
      this.cur = buildScene(env, g.bus.amb);
      this.cur.out.gain.setTargetAtTime(1, t, 0.8);
    }
    const s = this.cur;
    s.day.gain.setTargetAtTime(dayK, t, 0.5);
    s.night.gain.setTargetAtTime(1 - dayK, t, 0.5);
    s.events(dayK);
  }
}

/** A soft murmur of other visitors: two voice-band noises with a speech-like flutter. */
export class Murmur {
  private out: GainNode | null = null;

  update(on: boolean) {
    const g = audio();
    if (!g || g.ctx.state !== 'running') return;
    if (!this.out) {
      if (!on) return;
      const { ctx } = g;
      this.out = ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(g.bus.sfx); // through the room's reverb
      const low = loop(this.out, 'pink', 'bandpass', 420, 0.9, 0.5, 0.22, 0.31, 90);
      const high = loop(this.out, 'pink', 'bandpass', 1250, 1.6, 0.22, 0.12, 0.53, 220);
      // Syllable-rate flutter, at rates that never line up.
      for (const [r, depth, layer] of [[3.7, 0.12, low], [5.3, 0.08, high]] as const) {
        const o = ctx.createOscillator();
        o.frequency.value = r;
        const d = ctx.createGain();
        d.gain.value = depth;
        o.connect(d).connect(layer.gain.gain);
        o.start();
      }
    }
    this.out.gain.setTargetAtTime(on ? 0.1 : 0, g.ctx.currentTime, 0.9);
  }
}
