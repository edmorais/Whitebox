import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Ground height inside the building plot (just under the floor slabs). */
export const PLOT_Y = -0.03;

/**
 * A square terrain mesh, dense near the centre and coarse at the horizon.
 * `height` and `color` are sampled per vertex.
 */
export function makeTerrain(
  height: (x: number, z: number) => number,
  color: (x: number, z: number, h: number) => THREE.Color,
  extent = 1800,
  n = 280,
): THREE.BufferGeometry {
  const coord = (i: number) => {
    const u = (i / n) * 2 - 1;
    const a = Math.abs(u);
    // ~1.3 m spacing at the centre, growing toward the edge.
    const f = 0.2 * a + 0.8 * a * a * a;
    return Math.sign(u) * f * extent;
  };
  const xs = Array.from({ length: n + 1 }, (_, i) => coord(i));
  const pos = new Float32Array((n + 1) * (n + 1) * 3);
  const col = new Float32Array((n + 1) * (n + 1) * 3);
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const k = j * (n + 1) + i;
      const x = xs[i], z = xs[j];
      const h = height(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      const c = color(x, z, h);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Linear-space colour from an sRGB hex, for vertex colours. */
export const lin = (hex: string) => new THREE.Color(hex);

export interface Scatter {
  x: number;
  z: number;
  y: number;
  s: number;
  r: number;
  c: number;
}

/** Instanced meshes for trees, rocks and other props. */
export function instanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: { matrix: THREE.Matrix4; color?: THREE.Color }[],
  shadows = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, it.matrix);
    if (it.color) mesh.setColorAt(i, it.color);
  });
  mesh.count = items.length;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Icosphere with its vertices pushed around, for natural-looking foliage and rocks. */
export function lumpy(radius: number, detail: number, amount: number, seed: number, smooth = false): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(radius, detail);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  // Weld shared corners so displaced vertices stay joined (and normals can be smooth).
  const g = mergeVertices(base);
  base.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (rand() - 0.5) * amount;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  if (!smooth) {
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    return flat;
  }
  g.computeVertexNormals();
  return g;
}

/** A soft, many-lobed tree crown about 1 unit across, smooth shaded. */
function crownGeometry(): THREE.BufferGeometry {
  const lobes: THREE.BufferGeometry[] = [];
  const spots: [number, number, number, number][] = [
    [0, 0.05, 0, 0.8], [0.42, -0.1, 0.18, 0.56], [-0.38, -0.05, 0.28, 0.54],
    [0.1, -0.12, -0.45, 0.56], [-0.12, 0.38, -0.08, 0.52],
  ];
  spots.forEach(([x, y, z, r], i) => {
    const l = lumpy(r, 1, 0.2, 11 + i * 7, true);
    l.translate(x, y, z);
    lobes.push(l);
  });
  const g = mergeGeometries(lobes)!;
  lobes.forEach((l) => l.dispose());
  return g;
}

/**
 * Tree crowns as two instanced meshes: detailed ones near the plot (with
 * shadows), and cheap blobs further away, where the detail cannot be seen.
 */
export function treeCrowns(items: { matrix: THREE.Matrix4; color: THREE.Color }[], material: THREE.Material, nearRadius = 260): THREE.Object3D[] {
  const near: typeof items = [];
  const far: typeof items = [];
  const p = new THREE.Vector3();
  for (const it of items) {
    p.setFromMatrixPosition(it.matrix);
    (Math.hypot(p.x, p.z) < nearRadius ? near : far).push(it);
  }
  return [instanced(treeGeo.crown, material, near), instanced(treeGeo.crownFar, material, far, false)];
}

/** Simple tree parts shared by several environments. */
export const treeGeo = {
  trunk: (() => {
    const g = new THREE.CylinderGeometry(0.12, 0.22, 1, 7);
    g.translate(0, 0.5, 0);
    return g;
  })(),
  crown: crownGeometry(),
  /** Cheap single-blob crown for distant trees. */
  crownFar: lumpy(0.95, 1, 0.25, 5, true),
  cone: (() => {
    const g = new THREE.ConeGeometry(1, 1, 9);
    g.translate(0, 0.5, 0);
    return g;
  })(),
};
