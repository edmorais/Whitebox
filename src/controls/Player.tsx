import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import type { Part } from '../core/catalog';
import { MAX_Y } from '../core/grid';
import { wedgeHeightAt } from '../core/structure';
import type { Vec3 } from '../core/types';
import { useStructure } from '../state/structure';
import { useUI } from '../state/ui';
import { PLOT_Y } from '../world/env/terrain';
import { Input, updateInput } from './input';

export const EYE = 1.62;
const HEIGHT = 1.8;
const RADIUS = 0.28;
const STEP = 0.36;
const GRAVITY = 22;
const JUMP = 6.2;
const WALK = 3.3;
const RUN = 6.5;
const FLY = 9;
/** Photo mode moves the camera at this fraction of normal speed, for fine framing. */
const PHOTO_SLOW = 0.12;
const LIMIT = 85;

/** Camera and player state, shared with the build tools and the UI. */
export const player = {
  pos: new THREE.Vector3(0, 14, 36),
  yaw: 0,
  pitch: -0.35,
  vy: 0,
  grounded: false,
  /** Set to teleport on the next frame. */
  pending: null as null | { pos: Vec3; yaw: number; pitch: number; walk?: boolean },
  /** An eased camera move in progress (input is ignored until it ends). */
  glide: null as null | { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; pitch0: number; pitch1: number; t: number; dur: number },
};

/** Walking bob state: phase along the stride and how much bob to apply. Footsteps fall at each multiple of π. */
export const bob = { phase: 0, amount: 0 };

export function teleport(pos: Vec3, yaw: number, pitch: number, walk = false) {
  player.glide = null;
  player.pending = { pos, yaw, pitch, walk };
}

const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ease the camera to a new place and direction instead of jumping there. */
export function glideTo(pos: Vec3, yaw: number, pitch: number, seconds = 1.1) {
  if (reducedMotion) { teleport(pos, yaw, pitch); return; }
  player.pending = null;
  // Turn the short way round.
  let dy = (yaw - player.yaw) % (Math.PI * 2);
  if (dy > Math.PI) dy -= Math.PI * 2;
  if (dy < -Math.PI) dy += Math.PI * 2;
  const to = new THREE.Vector3(...pos);
  const dist = player.pos.distanceTo(to);
  player.glide = {
    from: player.pos.clone(), to, yaw0: player.yaw, yaw1: player.yaw + dy, pitch0: player.pitch, pitch1: pitch, t: 0,
    // Short hops are quick; long flights take a little longer.
    dur: Math.min(seconds * 1.6, Math.max(0.35, seconds * Math.min(1, 0.35 + dist / 60))),
  };
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const _q: Part[] = [];
const _min: Vec3 = [0, 0, 0];
const _max: Vec3 = [0, 0, 0];

function solidsNear(x: number, z: number, y0: number, y1: number): Part[] {
  const index = useStructure.getState().index;
  _min[0] = x - 1; _min[1] = y0; _min[2] = z - 1;
  _max[0] = x + 1; _max[1] = y1; _max[2] = z + 1;
  _q.length = 0;
  return index.query(_min, _max, _q);
}

/** Does the player's body (above step height) overlap a solid box? */
function blocked(x: number, z: number, feet: number): boolean {
  const y0 = feet + STEP, y1 = feet + HEIGHT;
  for (const p of solidsNear(x, z, y0, y1)) {
    if (!p.solid || p.shape === 'wedge') continue;
    if (p.max[1] <= y0 || p.min[1] >= y1) continue;
    if (x + RADIUS <= p.min[0] || x - RADIUS >= p.max[0]) continue;
    if (z + RADIUS <= p.min[2] || z - RADIUS >= p.max[2]) continue;
    return true;
  }
  return false;
}

/** Highest walkable surface under the player that is no more than a step above the feet. */
export function groundAt(x: number, z: number, feet: number): number {
  let g = PLOT_Y;
  const r = RADIUS * 0.7;
  for (const p of solidsNear(x, z, -1, feet + STEP + 0.01)) {
    if (!p.solid) continue;
    if (x + r <= p.min[0] || x - r >= p.max[0] || z + r <= p.min[2] || z - r >= p.max[2]) continue;
    const top = p.shape === 'wedge' ? wedgeHeightAt(p, x, z) : p.max[1];
    if (top <= feet + STEP && top > g) g = top;
  }
  return g;
}

/** What the player is standing on: a piece's material, or null for the open ground. */
export function surfaceAt(x: number, z: number, feet: number): Part['mat'] | null {
  let best: Part | null = null;
  let top = -Infinity;
  const r = RADIUS * 0.7;
  for (const p of solidsNear(x, z, feet - 0.3, feet + 0.1)) {
    if (!p.solid) continue;
    if (x + r <= p.min[0] || x - r >= p.max[0] || z + r <= p.min[2] || z - r >= p.max[2]) continue;
    const h = p.shape === 'wedge' ? wedgeHeightAt(p, x, z) : p.max[1];
    if (h <= feet + 0.1 && h > top) { top = h; best = p; }
  }
  return best && top > feet - 0.3 ? best.mat : null;
}

function headBump(x: number, z: number, head: number, feet: number): boolean {
  for (const p of solidsNear(x, z, feet, head + 0.1)) {
    if (!p.solid || p.shape === 'wedge') continue;
    if (p.min[1] < feet + STEP || p.min[1] > head) continue;
    if (x + RADIUS <= p.min[0] || x - RADIUS >= p.max[0] || z + RADIUS <= p.min[2] || z - RADIUS >= p.max[2]) continue;
    return true;
  }
  return false;
}

/** Under a ceiling, or close to walls: the camera is inside the build. */
export function isIndoors(p: THREE.Vector3): boolean {
  const index = useStructure.getState().index;
  const up = index.raycast([p.x, p.y, p.z], [0, 1, 0], 12);
  if (up && up.normal[1] < -0.5) return true;
  const r = 3;
  for (const part of index.query([p.x - r, p.y - r, p.z - r], [p.x + r, p.y + r, p.z + r])) {
    const dx = Math.max(part.min[0] - p.x, 0, p.x - part.max[0]);
    const dy = Math.max(part.min[1] - p.y, 0, p.y - part.max[1]);
    const dz = Math.max(part.min[2] - p.z, 0, p.z - part.max[2]);
    if (dx * dx + dy * dy + dz * dz < r * r) return true;
  }
  return false;
}

export function PlayerController() {
  const { camera, gl } = useThree();
  const mode = useUI((s) => s.mode);

  // Entering walk mode: drop to the floor under the camera.
  useEffect(() => {
    if (mode === 'walk') {
      // A jump to the visitor start is already on its way: let it land.
      if (player.pending) return;
      // Settle down to eye height on the floor below, rather than dropping there.
      const feet = groundAt(player.pos.x, player.pos.z, player.pos.y - EYE + 0.5);
      player.vy = 0;
      glideTo([player.pos.x, feet + EYE, player.pos.z], player.yaw, Math.max(-0.6, Math.min(0.4, player.pitch)), 0.55);
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [mode]);

  useEffect(() => {
    const onLock = () => {
      const locked = document.pointerLockElement === gl.domElement;
      const ui = useUI.getState();
      ui.set({ pointerLocked: locked });
    };
    document.addEventListener('pointerlockchange', onLock);
    return () => document.removeEventListener('pointerlockchange', onLock);
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    updateInput(dt);
    const ui = useUI.getState();
    if (player.pending) {
      const p = player.pending;
      player.pos.set(...p.pos);
      player.yaw = p.yaw;
      player.pitch = p.pitch;
      player.vy = 0;
      player.pending = null;
    }
    if (player.glide) {
      const g = player.glide;
      g.t = Math.min(1, g.t + dt / g.dur);
      const k = easeInOut(g.t);
      player.pos.lerpVectors(g.from, g.to, k);
      player.yaw = g.yaw0 + (g.yaw1 - g.yaw0) * k;
      player.pitch = g.pitch0 + (g.pitch1 - g.pitch0) * k;
      player.vy = 0;
      if (g.t >= 1) player.glide = null;
      camera.position.copy(player.pos);
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
      return;
    }
    const panelOpen = ui.panel !== 'none' && ui.panel !== 'art';
    if (!panelOpen) {
      player.yaw += Input.look.yaw;
      player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch + Input.look.pitch));
    }
    const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const mx = panelOpen ? 0 : Input.move.x;
    const my = panelOpen ? 0 : Input.move.y;

    // Photo mode: the movement keys nudge the camera in fine steps for framing,
    // and the wheel zooms the lens instead of moving.
    const photo = ui.photo;
    if (photo && Input.wheel && !panelOpen) {
      const mm = Math.round(ui.photoMm * Math.pow(1.08, -Input.wheel));
      const next = Math.max(16, Math.min(135, mm === ui.photoMm ? ui.photoMm - Math.sign(Input.wheel) : mm));
      if (next !== ui.photoMm) ui.set({ photoMm: next });
    }

    if (ui.mode === 'build') {
      const speed = FLY * (Input.b.run.down ? 3 : 1) * (photo ? PHOTO_SLOW : 1);
      // Fly where the camera points: forward includes the pitch, so looking
      // down and pressing W dives toward what you are looking at.
      const cp = Math.cos(player.pitch);
      const view = new THREE.Vector3(fwd.x * cp, Math.sin(player.pitch), fwd.z * cp);
      player.pos.addScaledVector(view, my * speed * dt).addScaledVector(right, mx * speed * dt);
      player.pos.y += (panelOpen ? 0 : Input.lift) * speed * dt;
      if (!photo && Input.wheel && !Input.ctrl && !Input.shift) {
        const look = new THREE.Vector3();
        camera.getWorldDirection(look);
        // Small steps inside buildings, big ones across open ground.
        const step = isIndoors(player.pos) ? 0.5 : 2.5;
        player.pos.addScaledVector(look, -Input.wheel * step);
      }
      player.pos.x = Math.max(-LIMIT * 2, Math.min(LIMIT * 2, player.pos.x));
      player.pos.z = Math.max(-LIMIT * 2, Math.min(LIMIT * 2, player.pos.z));
      player.pos.y = Math.max(0.4, Math.min(MAX_Y + 40, player.pos.y));
    } else {
      const speed = (Input.b.run.down ? RUN : WALK) * (photo ? PHOTO_SLOW * 2 : 1);
      let feet = player.pos.y - EYE;
      const px = player.pos.x, pz = player.pos.z;
      const dx = (fwd.x * my + right.x * mx) * speed * dt;
      const dz = (fwd.z * my + right.z * mx) * speed * dt;
      // Move one axis at a time so the player slides along walls.
      const nx = Math.max(-LIMIT, Math.min(LIMIT, player.pos.x + dx));
      if (!blocked(nx, player.pos.z, feet)) player.pos.x = nx;
      const nz = Math.max(-LIMIT, Math.min(LIMIT, player.pos.z + dz));
      if (!blocked(player.pos.x, nz, feet)) player.pos.z = nz;

      const ground = groundAt(player.pos.x, player.pos.z, feet);
      if (player.grounded && Input.b.jump.pressed && !photo && !ui.tour) {
        player.vy = JUMP;
        player.grounded = false;
      }
      if (player.vy <= 0 && feet <= ground + 0.05 && feet >= ground - STEP) {
        // On the ground: follow steps and slopes smoothly.
        feet = feet + (ground - feet) * Math.min(1, dt * 18);
        if (Math.abs(ground - feet) < 0.01) feet = ground;
        player.vy = 0;
        player.grounded = true;
      } else {
        player.vy -= GRAVITY * dt;
        feet += player.vy * dt;
        if (player.vy > 0 && headBump(player.pos.x, player.pos.z, feet + HEIGHT, feet)) player.vy = 0;
        const g2 = groundAt(player.pos.x, player.pos.z, feet + Math.max(0, -player.vy * dt));
        if (feet <= g2) {
          feet = g2;
          player.vy = 0;
          player.grounded = true;
        } else player.grounded = false;
      }
      if (feet < PLOT_Y - 5) { feet = PLOT_Y; player.vy = 0; }
      player.pos.y = feet + EYE;

      // Stride: the phase advances with distance walked, so the bob matches the steps.
      const moved = Math.hypot(player.pos.x - px, player.pos.z - pz);
      // No stride (and no footsteps) while nudging the camera for a photo.
      const target = player.grounded && moved > 0.0005 && !photo ? Math.min(1, moved / dt / WALK) : 0;
      bob.amount += (target - bob.amount) * Math.min(1, dt * 8);
      if (!photo) bob.phase += moved * 2.3;
    }

    camera.position.copy(player.pos);
    let roll = 0;
    if (ui.mode === 'walk' && bob.amount > 0.001) {
      // Two dips per stride (one per footfall), a slight sway and roll with each step.
      const k = bob.amount;
      camera.position.y += Math.sin(bob.phase * 2) * 0.038 * k - 0.012 * k;
      camera.position.addScaledVector(right, Math.sin(bob.phase) * 0.018 * k);
      roll = Math.sin(bob.phase) * 0.0045 * k;
    }
    camera.rotation.set(player.pitch, player.yaw, roll, 'YXZ');
  });

  return null;
}
