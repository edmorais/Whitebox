import type { PartMat } from '../core/catalog';
import { audio, burst, output, rand, tone } from './engine';

type At = [number, number, number];

// --------------------------------------------------------------------- interface

let lastUi = 0;
/** A soft click for buttons and tiles. */
export function uiClick(strong = false) {
  const g = audio();
  if (!g || g.ctx.currentTime - lastUi < 0.03) return;
  lastUi = g.ctx.currentTime;
  const out = output('ui', undefined, strong ? 1 : 0.8);
  if (!out) return;
  tone(out, { f: strong ? 1250 : 1500, f2: strong ? 900 : 1150, dur: 0.045, gain: 0.16, type: 'triangle' });
  burst(out, { f: 3800, q: 1.5, dur: 0.012, gain: 0.05 });
}

/** A panel or menu opening. */
export function uiOpen() {
  const out = output('ui', undefined, 0.6);
  if (!out) return;
  burst(out, { kind: 'pink', type: 'bandpass', f: 500, f2: 1800, q: 0.8, dur: 0.16, gain: 0.08, attack: 0.04 });
  tone(out, { f: 660, dur: 0.12, gain: 0.05, attack: 0.02 });
}

/** A toast: a gentle two-note chime, or a low muted note for an error. */
export function uiToast(error = false) {
  const out = output('ui', undefined, 0.7);
  if (!out) return;
  if (error) {
    tone(out, { f: 330, dur: 0.22, gain: 0.12, type: 'triangle' });
    tone(out, { f: 247, at: 0.09, dur: 0.3, gain: 0.12, type: 'triangle' });
  } else {
    tone(out, { f: 988, dur: 0.35, gain: 0.07 });
    tone(out, { f: 1319, at: 0.07, dur: 0.45, gain: 0.06 });
  }
}

let lastTick = 0;
/** The ghost snapping to a new spot on the grid: barely there. */
export function snapTick() {
  const g = audio();
  if (!g || g.ctx.currentTime - lastTick < 0.045) return;
  lastTick = g.ctx.currentTime;
  const out = output('ui', undefined, 0.5);
  if (!out) return;
  tone(out, { f: rand(2500, 2700), dur: 0.018, gain: 0.05, type: 'square' });
}

// --------------------------------------------------------------------- building

type Family = 'wood' | 'stone' | 'soft' | 'glass' | 'metal' | 'brick';
const FAMILY: Record<PartMat, Family> = {
  oak: 'wood', walnut: 'wood', plaster: 'soft', concrete: 'stone', marble: 'stone', terrazzo: 'stone',
  brick: 'brick', metal: 'metal', glass: 'glass', trim: 'metal', fabric: 'soft', leaf: 'soft', bark: 'wood',
};

/** A piece of this material landing in place. */
export function place(mat: PartMat, at: At, size = 1) {
  const out = output('sfx', at, Math.min(1.2, 0.7 + size * 0.12));
  if (!out) return;
  const p = rand(0.92, 1.08);
  switch (FAMILY[mat]) {
    case 'wood':
      tone(out, { f: 190 * p, f2: 120, dur: 0.12, gain: 0.5 });
      burst(out, { f: 900 * p, q: 3, dur: 0.07, gain: 0.35 });
      burst(out, { f: 2400, q: 2, dur: 0.02, gain: 0.12 });
      break;
    case 'stone':
      tone(out, { f: 85 * p, f2: 55, dur: 0.2, gain: 0.7 });
      burst(out, { kind: 'pink', type: 'lowpass', f: 1200, dur: 0.09, gain: 0.4 });
      burst(out, { f: 3200, q: 1, dur: 0.015, gain: 0.15 });
      break;
    case 'brick':
      tone(out, { f: 110 * p, f2: 70, dur: 0.16, gain: 0.55 });
      burst(out, { kind: 'white', f: 1800, q: 0.7, dur: 0.12, gain: 0.25 });
      break;
    case 'soft':
      tone(out, { f: 120 * p, f2: 80, dur: 0.14, gain: 0.45 });
      burst(out, { kind: 'pink', type: 'lowpass', f: 700, dur: 0.12, gain: 0.35 });
      break;
    case 'glass':
      // Inharmonic partials ring like a pane.
      [1, 1.47, 2.09, 2.76].forEach((k, i) => tone(out, { f: 1900 * p * k, dur: 0.5 - i * 0.08, gain: 0.09 / (i + 1) }));
      burst(out, { f: 5000, q: 2, dur: 0.02, gain: 0.08 });
      break;
    case 'metal':
      [1, 2.32, 4.25].forEach((k, i) => tone(out, { f: 520 * p * k, dur: 0.6 - i * 0.12, gain: 0.12 / (i + 1), type: 'triangle' }));
      burst(out, { f: 2600, q: 4, dur: 0.03, gain: 0.15 });
      break;
  }
}

/** Something erased: a soft puff that falls away. */
export function erase(at: At) {
  const out = output('sfx', at, 0.8);
  if (!out) return;
  burst(out, { kind: 'pink', type: 'bandpass', f: 1600, f2: 300, q: 0.8, dur: 0.22, gain: 0.35, attack: 0.01 });
  tone(out, { f: 300, f2: 140, dur: 0.15, gain: 0.12 });
}

/** A painting going onto its hook: a wooden knock and a little wire tick. */
export function hang(at: At) {
  const out = output('sfx', at, 0.9);
  if (!out) return;
  tone(out, { f: 240, f2: 150, dur: 0.1, gain: 0.35 });
  burst(out, { f: 1100, q: 4, dur: 0.06, gain: 0.25 });
  tone(out, { f: 3100, at: 0.06, dur: 0.05, gain: 0.04, type: 'triangle' });
}

/** A light fitting clicking on. */
export function lightOn(at: At) {
  const out = output('sfx', at, 0.8);
  if (!out) return;
  burst(out, { f: 3000, q: 6, dur: 0.012, gain: 0.25 });
  tone(out, { f: 120, at: 0.02, dur: 0.25, gain: 0.03, type: 'sawtooth', attack: 0.05 });
  tone(out, { f: 1760, at: 0.03, dur: 0.18, gain: 0.03 });
}

// --------------------------------------------------------------------- footsteps

export type Surface = 'wood' | 'stone' | 'soft' | 'metal' | 'brick' | 'glass' | 'grass' | 'sand' | 'snow' | 'pavement';
export const surfaceOf = (m: PartMat): Surface => FAMILY[m];

/** One footfall. `heavy` for the landing after a jump. */
export function step(surface: Surface, at: At, heavy = false) {
  const out = output('steps', at, heavy ? 1.4 : rand(0.8, 1));
  if (!out) return;
  const p = rand(0.9, 1.1);
  switch (surface) {
    case 'wood':
      tone(out, { f: 140 * p, f2: 95, dur: 0.07, gain: 0.32 });
      burst(out, { f: 750 * p, q: 2.5, dur: 0.05, gain: 0.22 });
      break;
    case 'stone': case 'pavement': case 'brick': case 'glass':
      // Hard heels: a sharp click over a dull knock.
      burst(out, { f: 2800 * p, q: 2, dur: 0.025, gain: 0.22 });
      tone(out, { f: 95 * p, f2: 70, dur: 0.06, gain: 0.2 });
      if (surface === 'pavement') burst(out, { kind: 'white', f: 4000, q: 0.6, dur: 0.05, gain: 0.05 });
      break;
    case 'soft':
      burst(out, { kind: 'pink', type: 'lowpass', f: 900, dur: 0.07, gain: 0.75 });
      tone(out, { f: 110 * p, f2: 80, dur: 0.05, gain: 0.12 });
      break;
    case 'metal':
      burst(out, { f: 2200, q: 3, dur: 0.03, gain: 0.18 });
      [1, 2.7].forEach((k) => tone(out, { f: 340 * p * k, dur: 0.22, gain: 0.05, type: 'triangle' }));
      break;
    case 'grass':
      burst(out, { kind: 'white', type: 'bandpass', f: 2600 * p, q: 0.6, dur: 0.12, gain: 0.3, attack: 0.02 });
      burst(out, { kind: 'pink', type: 'lowpass', f: 400, dur: 0.06, gain: 0.45 });
      break;
    case 'sand':
      burst(out, { kind: 'white', type: 'bandpass', f: 1600 * p, q: 0.8, dur: 0.16, gain: 0.45, attack: 0.03 });
      burst(out, { kind: 'pink', type: 'lowpass', f: 500, dur: 0.08, gain: 0.3, attack: 0.02 });
      break;
    case 'snow':
      // Crunch: a quick run of tiny grains, then a dull press.
      for (let i = 0; i < 5; i++) burst(out, { kind: 'white', f: rand(1800, 4200), q: 3, at: i * 0.018, dur: 0.02, gain: 0.38 });
      burst(out, { kind: 'pink', type: 'lowpass', f: 600, at: 0.02, dur: 0.12, gain: 0.35, attack: 0.03 });
      break;
  }
}

/** A camera shutter: two quick mechanical clicks with a little body. */
export function shutter() {
  const out = output('ui', undefined, 1);
  if (!out) return;
  burst(out, { f: 3200, q: 1.2, dur: 0.018, gain: 0.35 });
  tone(out, { f: 180, f2: 90, dur: 0.05, gain: 0.18 });
  burst(out, { f: 2400, q: 1.5, at: 0.07, dur: 0.02, gain: 0.25 });
  tone(out, { f: 150, f2: 80, at: 0.07, dur: 0.05, gain: 0.12 });
}
