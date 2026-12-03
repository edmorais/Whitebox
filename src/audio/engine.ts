/**
 * Whitebox sound engine. Every sound is synthesised with Web Audio: nothing
 * to download or license, and it works offline. Browsers only allow audio
 * after the person interacts with the page, so the context starts on the
 * first pointer or key press.
 *
 * Signal flow:
 *   ui ──────────────────────────────┐
 *   sfx ───┬─────────────────────────┤
 *   steps ─┼─ (send) → reverb ───────┼→ master → limiter → speakers
 *   amb → muffle (indoor lowpass) ───┘
 */

export type Bus = 'ui' | 'sfx' | 'steps' | 'amb';

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  bus: Record<Bus, GainNode>;
  reverbSend: GainNode;
  muffle: BiquadFilterNode;
  noise: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer };
}

let g: Graph | null = null;
let volume = 0.7;
let muted = false;
const readyListeners = new Set<(g: Graph) => void>();

export const audio = () => g;
export function onAudioReady(fn: (g: Graph) => void) {
  if (g) fn(g);
  else readyListeners.add(fn);
}

function noiseBuffer(ctx: AudioContext, kind: 'white' | 'pink' | 'brown', seconds = 4): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') {
      // Paul Kellet's filter.
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  // Fade the ends together so loops do not click.
  const f = Math.min(2000, n / 4);
  for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
  return buf;
}

/** A soft room: stereo noise that decays over about two seconds. */
function impulse(ctx: AudioContext, seconds = 2.2): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 80 ? i / 80 : 1);
    }
  }
  return buf;
}

function build(): Graph | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC({ latencyHint: 'interactive' });
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10; limiter.knee.value = 6; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.2;
  limiter.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(limiter);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx);
  const reverbOut = ctx.createGain();
  reverbOut.gain.value = 0.9;
  reverb.connect(reverbOut).connect(master);
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0;
  reverbSend.connect(reverb);

  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 18000;
  muffle.Q.value = 0.5;
  muffle.connect(master);

  const mk = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const bus = { ui: mk(0.55), sfx: mk(0.9), steps: mk(0.55), amb: mk(0.6) };
  bus.ui.connect(master);
  bus.sfx.connect(master);
  bus.sfx.connect(reverbSend);
  bus.steps.connect(master);
  bus.steps.connect(reverbSend);
  bus.amb.connect(muffle);
  return { ctx, master, bus, reverbSend, muffle, noise: { white: noiseBuffer(ctx, 'white', 2), pink: noiseBuffer(ctx, 'pink'), brown: noiseBuffer(ctx, 'brown') } };
}

/** Call once at start-up: audio begins on the first interaction. */
export function installAudio() {
  const start = () => {
    if (!g) {
      g = build();
      if (!g) return;
      readyListeners.forEach((f) => f(g!));
      readyListeners.clear();
    }
    if (g.ctx.state === 'suspended') void g.ctx.resume();
  };
  addEventListener('pointerdown', start, { capture: true });
  addEventListener('keydown', start, { capture: true });
  // Silence the gallery while its tab is in the background.
  document.addEventListener('visibilitychange', () => {
    if (!g) return;
    if (document.hidden) void g.ctx.suspend();
    else void g.ctx.resume();
  });
}

export function setVolume(v: number, mute: boolean) {
  volume = v;
  muted = mute;
  if (g) g.master.gain.setTargetAtTime(mute ? 0 : v, g.ctx.currentTime, 0.05);
}

/** How "inside" the listener is, 0..1: more reverb for effects, a muffled outside. */
export function setIndoor(k: number) {
  if (!g) return;
  const t = g.ctx.currentTime;
  g.reverbSend.gain.setTargetAtTime(0.06 + 0.32 * k, t, 0.4);
  g.muffle.frequency.setTargetAtTime(18000 - 17000 * Math.pow(k, 0.6), t, 0.4);
  g.bus.amb.gain.setTargetAtTime(0.6 - 0.36 * k, t, 0.4);
}

/** Place the listener at the camera. */
export function setListener(px: number, py: number, pz: number, fx: number, fy: number, fz: number) {
  if (!g) return;
  const l = g.ctx.listener;
  const t = g.ctx.currentTime;
  if (l.positionX) {
    l.positionX.setTargetAtTime(px, t, 0.02); l.positionY.setTargetAtTime(py, t, 0.02); l.positionZ.setTargetAtTime(pz, t, 0.02);
    l.forwardX.setTargetAtTime(fx, t, 0.02); l.forwardY.setTargetAtTime(fy, t, 0.02); l.forwardZ.setTargetAtTime(fz, t, 0.02);
    l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
  } else {
    l.setPosition(px, py, pz);
    l.setOrientation(fx, fy, fz, 0, 1, 0);
  }
}

// ----------------------------------------------------------------- building blocks

/** Where a one-shot sound goes: a bus, optionally placed in the world. */
export function output(bus: Bus, at?: [number, number, number], gain = 1): AudioNode | null {
  if (!g || muted) return null;
  const { ctx } = g;
  const v = ctx.createGain();
  v.gain.value = gain;
  if (at) {
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    // Building happens from a distance, so effects fall off gently;
    // footsteps are right underfoot and stay close.
    p.refDistance = bus === 'steps' ? 3 : 12;
    p.rolloffFactor = bus === 'steps' ? 1.2 : 0.7;
    p.maxDistance = 200;
    p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2];
    v.connect(p).connect(g.bus[bus]);
  } else v.connect(g.bus[bus]);
  return v;
}

/** A decaying tone. */
export function tone(dest: AudioNode, o: { f: number; f2?: number; type?: OscillatorType; at?: number; dur: number; gain: number; attack?: number }) {
  const ctx = g!.ctx;
  const t = ctx.currentTime + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  const e = ctx.createGain();
  const a = o.attack ?? 0.004;
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(o.gain, t + a);
  e.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
  osc.connect(e).connect(dest);
  osc.start(t);
  osc.stop(t + a + o.dur + 0.05);
}

/** A filtered burst of noise. */
export function burst(dest: AudioNode, o: {
  kind?: 'white' | 'pink' | 'brown'; type?: BiquadFilterType; f: number; f2?: number; q?: number;
  at?: number; dur: number; gain: number; attack?: number;
}) {
  const { ctx, noise } = g!;
  const t = ctx.currentTime + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noise[o.kind ?? 'white'];
  const filt = ctx.createBiquadFilter();
  filt.type = o.type ?? 'bandpass';
  filt.frequency.setValueAtTime(o.f, t);
  if (o.f2) filt.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  filt.Q.value = o.q ?? 1;
  const e = ctx.createGain();
  const a = o.attack ?? 0.002;
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(o.gain, t + a);
  e.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
  src.connect(filt).connect(e).connect(dest);
  const off = Math.random() * 1.5;
  src.start(t, off);
  src.stop(t + a + o.dur + 0.05);
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
