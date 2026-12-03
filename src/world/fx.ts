import { useGallery } from '../state/gallery';

/**
 * Shared state for world animations. Things that appear because a gallery
 * was opened should simply be there; things the player adds should arrive
 * with a little motion.
 */
export const fx = {
  /** When the current gallery was loaded (ms, performance clock). */
  loadedAt: performance.now(),
  /** Piece id → when its drop-in animation starts. */
  born: new Map<string, number>(),
};

useGallery.subscribe((s, prev) => {
  if (s.slotId !== prev.slotId) {
    fx.loadedAt = performance.now();
    fx.born.clear();
  }
});

/** True once the gallery has been open long enough that changes come from the player. */
export const settled = () => performance.now() - fx.loadedAt > 900;

const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const motionOn = () => !reducedMotion;

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
/** Overshoots a little, then settles: for things landing in place. */
export function easeOutBack(t: number, s = 1.6) {
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInCubic = (t: number) => t * t * t;
