import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part, Shape } from '../core/catalog';

/** Unit shapes centred on the origin, scaled per instance. */
function unitWedge(): THREE.BufferGeometry {
  // Rises toward +Z: low edge at z = -0.5, high edge at z = +0.5.
  type V = [number, number, number];
  const v = (x: number, y: number, z: number): V => [x - 0.5, y - 0.5, z - 0.5];
  const A = v(0, 0, 0), B = v(1, 0, 0), C = v(1, 0, 1), D = v(0, 0, 1), E = v(1, 1, 1), F = v(0, 1, 1);
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  // Each face is wound so that its normal points outward.
  const face = (pts: V[], n: V) => {
    const tri = (a: V, b: V, c: V) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cx = u[1] * w[2] - u[2] * w[1], cy = u[2] * w[0] - u[0] * w[2], cz = u[0] * w[1] - u[1] * w[0];
      const list = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [a, b, c] : [a, c, b];
      for (const p of list) {
        pos.push(...p);
        nrm.push(...n);
        uv.push(p[0] + 0.5, p[2] + 0.5);
      }
    };
    tri(pts[0], pts[1], pts[2]);
    if (pts.length === 4) tri(pts[0], pts[2], pts[3]);
  };
  const s = Math.SQRT1_2;
  face([A, B, C, D], [0, -1, 0]);
  face([D, C, E, F], [0, 0, 1]);
  face([A, B, E, F], [0, s, -s]);
  face([A, D, F], [-1, 0, 0]);
  face([B, C, E], [1, 0, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A soft, slightly lumpy sphere of diameter 1, for foliage. */
function unitBall(): THREE.BufferGeometry {
  // Weld the icosphere's corners so the normals are smooth, not faceted.
  const ico = new THREE.IcosahedronGeometry(0.5, 3);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  ico.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Deterministic bumps from the direction, so shared corners move together.
    const n = v.clone().normalize();
    const k = 1 + 0.09 * Math.sin(n.x * 9.1 + n.y * 4.3) * Math.cos(n.z * 7.7 - n.y * 3.1);
    p.setXYZ(i, v.x * k, v.y * k * 0.94, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

const geos: Partial<Record<Shape, THREE.BufferGeometry>> = {};

export function unitGeometry(shape: Shape): THREE.BufferGeometry {
  let g = geos[shape];
  if (g) return g;
  if (shape === 'box') g = new THREE.BoxGeometry(1, 1, 1);
  else if (shape === 'cyl') g = new THREE.CylinderGeometry(0.5, 0.5, 1, 28, 1);
  else if (shape === 'ball') g = unitBall();
  else if (shape === 'cone') g = new THREE.ConeGeometry(0.5, 1, 12, 1);
  else g = unitWedge();
  geos[shape] = g;
  return g;
}

const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/** Instance matrix for a part. */
export function partMatrix(part: Part, out: THREE.Matrix4): THREE.Matrix4 {
  const sx = part.max[0] - part.min[0];
  const sy = part.max[1] - part.min[1];
  const sz = part.max[2] - part.min[2];
  _p.set((part.min[0] + part.max[0]) / 2, (part.min[1] + part.max[1]) / 2, (part.min[2] + part.max[2]) / 2);
  if (part.shape === 'wedge') {
    _q.setFromAxisAngle(_up, (part.dir * Math.PI) / 2);
    if (part.dir % 2 === 1) _s.set(sz, sy, sx);
    else _s.set(sx, sy, sz);
  } else {
    _q.identity();
    _s.set(sx, sy, sz);
  }
  return out.compose(_p, _q, _s);
}
