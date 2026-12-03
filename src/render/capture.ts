import type { EffectComposer } from 'postprocessing';
import type * as THREE from 'three';

/**
 * Renders one frame at a higher resolution for photo mode. The scene's
 * composer, renderer and look shader register themselves here; a capture
 * scales the drawing buffer up, renders once, copies the framed part into a
 * 2D canvas in the same task (so the WebGL buffer is still readable), then
 * puts everything back as it was.
 */
export const captureHooks: {
  gl: THREE.WebGLRenderer | null;
  scene: THREE.Scene | null;
  camera: THREE.Camera | null;
  size: { width: number; height: number };
  composer: EffectComposer | null;
  /** Lets the look shader scale its brush and line widths with the resolution. */
  setScale: ((k: number) => void) | null;
} = { gl: null, scene: null, camera: null, size: { width: 1, height: 1 }, composer: null, setScale: null };

export interface Crop { x: number; y: number; w: number; h: number }

/** Largest image side we will render, to stay inside GPU limits and memory. */
const MAX_SIDE = 4096;

export function captureFrame(crop: Crop, wantScale = 2): HTMLCanvasElement | null {
  const { gl, scene, camera, size, composer } = captureHooks;
  if (!gl || !scene || !camera) return null;
  const prev = gl.getPixelRatio();
  const maxBuffer = Math.min(gl.capabilities.maxTextureSize, 8192);
  let ratio = prev * wantScale;
  ratio = Math.min(ratio, MAX_SIDE / Math.max(crop.w, crop.h), maxBuffer / Math.max(size.width, size.height));
  ratio = Math.max(ratio, prev);
  const resize = (r: number) => {
    gl.setPixelRatio(r);
    gl.setSize(size.width, size.height, false);
    composer?.setSize(size.width, size.height);
  };
  try {
    if (ratio !== prev) resize(ratio);
    captureHooks.setScale?.(ratio / prev);
    if (composer) composer.render(1 / 60);
    else gl.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(crop.w * ratio);
    out.height = Math.round(crop.h * ratio);
    out.getContext('2d')!.drawImage(gl.domElement, crop.x * ratio, crop.y * ratio, crop.w * ratio, crop.h * ratio, 0, 0, out.width, out.height);
    return out;
  } finally {
    captureHooks.setScale?.(1);
    if (ratio !== prev) resize(prev);
  }
}
