import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { captureHooks } from '../render/capture';
import { useUI } from '../state/ui';
import { raycastScene } from './picking';

const NORMAL_FOV = 65;
/** Vertical field of view of a full-frame (36 × 24 mm) camera at this focal length. */
export const fovForMm = (mm: number) => THREE.MathUtils.radToDeg(2 * Math.atan(12 / mm));

/** Where the clicked focus point is, for the reticle in the interface. */
export const focusMark = { x: 0, y: 0, at: 0 };
const focusListeners = new Set<() => void>();
export const onFocusMark = (f: () => void) => { focusListeners.add(f); return () => { focusListeners.delete(f); }; };

/**
 * Photo mode, scene side: registers the renderer for captures, eases the lens
 * to the chosen focal length, and focuses on whatever the player clicks.
 */
export function PhotoController() {
  const { gl, scene, camera, size } = useThree();
  captureHooks.gl = gl;
  captureHooks.scene = scene;
  captureHooks.camera = camera;
  captureHooks.size = { width: size.width, height: size.height };

  useFrame((_, dt) => {
    const ui = useUI.getState();
    const cam = camera as THREE.PerspectiveCamera;
    const target = ui.photo ? fovForMm(ui.photoMm) : NORMAL_FOV;
    if (Math.abs(cam.fov - target) > 0.01) {
      cam.fov += (target - cam.fov) * Math.min(1, dt * 10);
      if (Math.abs(cam.fov - target) < 0.02) cam.fov = target;
      cam.updateProjectionMatrix();
    }
  });

  // A click (not a drag) in photo mode sets the focus on what is under it.
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => { if (useUI.getState().photo) down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      const ui = useUI.getState();
      if (!ui.photo || !down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 5 || e.button !== 0) return;
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const o = ray.ray.origin, d = ray.ray.direction;
      const hits = raycastScene([o.x, o.y, o.z], [d.x, d.y, d.z], -1, 400);
      const dist = Math.min(hits.part?.dist ?? Infinity, hits.painting?.dist ?? Infinity);
      // Nothing built there: the open ground if the ray points down, else far away.
      const ground = d.y < -0.001 ? -o.y / d.y : Infinity;
      const nearest = Math.min(dist, ground);
      const along = Number.isFinite(nearest) ? nearest : 400;
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      ui.set({ photoFocus: Math.max(0.3, along * d.dot(fwd)) });
      focusMark.x = e.clientX - r.left;
      focusMark.y = e.clientY - r.top;
      focusMark.at = performance.now();
      focusListeners.forEach((f) => f());
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
  }, [gl, camera]);
  return null;
}
