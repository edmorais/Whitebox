import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Part, Shape } from '../core/catalog';
import { partMaterial } from '../render/materials';
import { partMatrix, unitGeometry } from '../render/geometry';
import { useStructure } from '../state/structure';

const _m = new THREE.Matrix4();
const _c = new THREE.Color();

/** One instanced mesh for all parts that share a shape and material. */
function PartBatch({ parts, shape, mat }: { parts: Part[]; shape: Shape; mat: Part['mat'] }) {
  const capacity = Math.max(16, 2 ** Math.ceil(Math.log2(parts.length + 1)));
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = unitGeometry(shape);
  const material = partMaterial(mat);
  const isGlass = mat === 'glass';

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < parts.length; i++) {
      mesh.setMatrixAt(i, partMatrix(parts[i], _m));
      mesh.setColorAt(i, _c.set(parts[i].color));
    }
    mesh.count = parts.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts, capacity]);

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[geometry, material, capacity]}
      castShadow={!isGlass}
      receiveShadow={!isGlass}
      renderOrder={isGlass ? 2 : 0}
    />
  );
}

export function Structure() {
  const parts = useStructure((s) => s.parts);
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
    </group>
  );
}
