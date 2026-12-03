import { useFrame } from '@react-three/fiber';
import * as sfx from '../audio/sfx';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Part, Shape } from '../core/catalog';
import { partMaterial } from '../render/materials';
import { partMatrix, unitGeometry } from '../render/geometry';
import { useStructure } from '../state/structure';
import { clamp01, easeInCubic, easeOutBack, fx, motionOn, settled } from './fx';

const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

/** How long a new piece takes to land, and how far above its place it starts. */
const DROP_MS = 420;
const DROP_H = 0.7;
/** How long an erased piece takes to shrink away. */
const GONE_MS = 240;

/** Matrix of a part, scaled about its centre by `k` and raised by `dy`. */
function animatedMatrix(part: Part, k: number, dy: number, out: THREE.Matrix4) {
  partMatrix(part, out).decompose(_p, _q, _s);
  _s.multiplyScalar(Math.max(k, 1e-4));
  _p.y += dy;
  return out.compose(_p, _q, _s);
}

function landing(part: Part, now: number, out: THREE.Matrix4): boolean {
  const start = fx.born.get(part.pieceId) ?? -1e9;
  const t = (now - start) / DROP_MS;
  if (t >= 1) { partMatrix(part, out); return true; }
  if (t <= 0) { animatedMatrix(part, 0, DROP_H, out); return false; }
  const e = easeOutBack(t);
  animatedMatrix(part, 0.72 + 0.28 * e, DROP_H * (1 - Math.min(1, e)), out);
  return false;
}

/** One instanced mesh for all parts that share a shape and material. */
function PartBatch({ parts, shape, mat }: { parts: Part[]; shape: Shape; mat: Part['mat'] }) {
  const capacity = Math.max(16, 2 ** Math.ceil(Math.log2(parts.length + 1)));
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = unitGeometry(shape);
  const material = partMaterial(mat);
  const isGlass = mat === 'glass';
  /** Indices of parts that are still landing. */
  const landingIdx = useRef<number[]>([]);
  // Free this mesh's own instance buffers when it is replaced or removed.
  useLayoutEffect(() => {
    const mesh = ref.current;
    return () => mesh?.dispose();
  }, [capacity]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const now = performance.now();
    landingIdx.current = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const born = fx.born.get(p.pieceId);
      if (born !== undefined && now - born < DROP_MS) {
        landingIdx.current.push(i);
        landing(p, now, _m);
      } else partMatrix(p, _m);
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, _c.set(p.color));
    }
    mesh.count = parts.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    // Leave room above for pieces still falling into place.
    if (landingIdx.current.length && mesh.boundingSphere) mesh.boundingSphere.radius += DROP_H;
  }, [parts, capacity]);

  useFrame(() => {
    const mesh = ref.current;
    const idx = landingIdx.current;
    if (!mesh || !idx.length) return;
    const now = performance.now();
    let pending = 0;
    for (const i of idx) {
      if (!landing(parts[i], now, _m)) pending++;
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (!pending) landingIdx.current = [];
  });

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[geometry, material, capacity]}
      // The geometry and material are shared by every piece: never dispose them here.
      dispose={null}
      castShadow={!isGlass}
      receiveShadow={!isGlass}
      renderOrder={isGlass ? 2 : 0}
    />
  );
}

/**
 * Parts of erased pieces shrink into themselves before they go. These meshes
 * are created and removed directly (not through React), so nothing can leave
 * one behind, and the shared geometry and materials are never disposed.
 */
class Vanisher {
  readonly root = new THREE.Group();
  private items: { start: number; meshes: { mesh: THREE.InstancedMesh; parts: Part[] }[] }[] = [];

  add(parts: Part[], start: number) {
    const map = new Map<string, Part[]>();
    for (const p of parts) {
      const k = p.shape + ':' + p.mat;
      const list = map.get(k) ?? [];
      list.push(p);
      map.set(k, list);
    }
    const meshes = [...map.values()].map((list) => {
      const mesh = new THREE.InstancedMesh(unitGeometry(list[0].shape), partMaterial(list[0].mat), list.length);
      list.forEach((p, i) => { mesh.setMatrixAt(i, partMatrix(p, _m)); mesh.setColorAt(i, _c.set(p.color)); });
      mesh.receiveShadow = true;
      mesh.renderOrder = list[0].mat === 'glass' ? 2 : 0;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
      return { mesh, parts: list };
    });
    this.items.push({ start, meshes });
  }

  update(now: number) {
    if (!this.items.length) return;
    this.items = this.items.filter((it) => {
      const t = clamp01((now - it.start) / GONE_MS);
      const k = 1 - easeInCubic(t);
      for (const { mesh, parts } of it.meshes) {
        if (t >= 1) {
          this.root.remove(mesh);
          mesh.dispose(); // frees only this mesh's instance buffers
          continue;
        }
        parts.forEach((p, i) => mesh.setMatrixAt(i, animatedMatrix(p, k, -0.12 * t, _m)));
        mesh.instanceMatrix.needsUpdate = true;
      }
      return t < 1;
    });
  }
}

/** Each new piece knocks into place as it lands (a few at most, for a dragged area); erasing puffs. */
function soundChanges(parts: Part[], fresh: string[], gone: Part[]) {
  if (fresh.length) {
    const freshSet = new Set(fresh);
    const first = new Map<string, Part>();
    for (const p of parts) if (freshSet.has(p.pieceId) && !first.has(p.pieceId) && p.mat !== 'trim') first.set(p.pieceId, p);
    const picks = [...first.values()];
    const step = Math.max(1, Math.floor(picks.length / 6));
    picks.filter((_, i) => i % step === 0).slice(0, 6).forEach((p) => {
      const delay = Math.max(0, (fx.born.get(p.pieceId) ?? 0) - performance.now()) + DROP_MS * 0.55;
      const at: [number, number, number] = [(p.min[0] + p.max[0]) / 2, p.min[1], (p.min[2] + p.max[2]) / 2];
      const size = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]);
      setTimeout(() => sfx.place(p.mat, at, Math.min(4, size)), delay);
    });
  }
  if (gone.length) {
    const p = gone[0];
    sfx.erase([(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2]);
  }
}

export function Structure() {
  const parts = useStructure((s) => s.parts);
  const prev = useRef<{ ids: Set<string>; parts: Part[] } | null>(null);
  const vanisher = useMemo(() => new Vanisher(), []);
  useFrame(() => vanisher.update(performance.now()));

  // Work out what the player just added or removed. This runs during render,
  // before the batches lay out their instances, so new pieces start in the air.
  useMemo(() => {
    const ids = new Set(parts.map((p) => p.pieceId));
    const before = prev.current;
    prev.current = { ids, parts };
    if (!before || !settled() || !motionOn()) return;
    const now = performance.now();
    const fresh: string[] = [];
    for (const id of ids) if (!before.ids.has(id)) fresh.push(id);
    // A whole floor dragged out lands as a quick ripple; huge changes just appear.
    if (fresh.length && fresh.length <= 400) fresh.forEach((id, i) => fx.born.set(id, now + Math.min(i * 12, 320)));
    const gone = before.parts.filter((p) => !ids.has(p.pieceId));
    if (gone.length && gone.length <= 3000) vanisher.add(gone, now);
    soundChanges(parts, fresh, gone);
  }, [parts, vanisher]);

  const groups = useMemo(() => {
    const map = new Map<string, { shape: Shape; mat: Part['mat']; parts: Part[] }>();
    for (const p of parts) {
      const key = p.shape + ':' + p.mat;
      let g = map.get(key);
      if (!g) map.set(key, (g = { shape: p.shape, mat: p.mat, parts: [] }));
      g.parts.push(p);
    }
    return [...map.entries()];
  }, [parts]);
  return (
    <group>
      {groups.map(([key, g]) => (
        <PartBatch key={key} shape={g.shape} mat={g.mat} parts={g.parts} />
      ))}
      <primitive object={vanisher.root} />
    </group>
  );
}
