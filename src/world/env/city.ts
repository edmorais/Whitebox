import * as THREE from 'three';
import { groundMaterial, triplanar } from '../../render/materials';
import { facade, rng, texture } from '../../render/textures';
import type { EnvBuild } from './nature';
import { PLOT_Y, instanced, makeTerrain, treeGeo } from './terrain';

type Style = 'glass' | 'office' | 'brick' | 'stucco';

interface CityOpts {
  block: number;
  road: number;
  extent: number;
  leaf: number;
  styles: Style[];
  floors: (r: () => number, dist: number) => number;
  seed: number;
  trees: boolean;
}

/** Collects box faces into one merged geometry per facade style, with world-scaled UVs. */
class Batch {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uvs: number[][]) {
    for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]] as const) {
      this.pos.push(...p);
      this.nrm.push(...n);
      this.uv.push(...t);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

const TILE = 14; // facade texture covers 4 bays × 4 floors of 3.5 m

function addBuilding(walls: Batch, roofs: Batch, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, uo: number, vo: number) {
  const v0 = vo, v1 = vo + (y1 - y0) / TILE;
  const side = (ax: number, az: number, bx: number, bz: number, n: number[]) => {
    const len = Math.hypot(bx - ax, bz - az) / TILE;
    walls.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, [[uo, v0], [uo + len, v0], [uo + len, v1], [uo, v1]]);
  };
  side(x0, z1, x1, z1, [0, 0, 1]);
  side(x1, z1, x1, z0, [1, 0, 0]);
  side(x1, z0, x0, z0, [0, 0, -1]);
  side(x0, z0, x0, z1, [-1, 0, 0]);
  roofs.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

function buildCity(o: CityOpts): EnvBuild {
  const r = rng(o.seed);
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    makeTerrain(() => PLOT_Y - 0.12, () => new THREE.Color(1, 1, 1), 2000, 60),
    groundMaterial('asphalt', 6, 0.9),
  );
  ground.receiveShadow = true;
  group.add(ground);

  // Plaza under the build volume.
  const paveMat = triplanar(new THREE.MeshStandardMaterial({ map: texture('paving'), roughness: 0.85 }), 4);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(140, 0.12, 140), paveMat);
  plaza.position.y = PLOT_Y - 0.06;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Road centrelines, symmetric around the plot.
  const lines: number[] = [];
  for (let p = 70 + o.road / 2; p < o.extent; p += o.block + o.road) lines.push(p, -p);
  lines.sort((a, b) => a - b);
  const intervals: [number, number][] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i] + o.road / 2, b = lines[i + 1] - o.road / 2;
    if (b - a > 10 && !(a < 0 && b > 0)) intervals.push([a, b]);
  }

  const curbs = new Batch();
  const curbTops = new Batch();
  const styles = new Map<Style, { walls: Batch; roofs: Batch }>();
  for (const s of o.styles) styles.set(s, { walls: new Batch(), roofs: new Batch() });
  const treeItems: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const trunkItems: { matrix: THREE.Matrix4 }[] = [];
  const m4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
  const curbH = 0.15;

  const split = (x0: number, z0: number, x1: number, z1: number, depth: number) => {
    const w = x1 - x0, d = z1 - z0;
    if ((w > o.leaf * 1.6 || d > o.leaf * 1.6) && depth < 6) {
      if (w >= d) {
        const m = x0 + w * (0.35 + r() * 0.3);
        split(x0, z0, m, z1, depth + 1);
        split(m, z0, x1, z1, depth + 1);
      } else {
        const m = z0 + d * (0.35 + r() * 0.3);
        split(x0, z0, x1, m, depth + 1);
        split(x0, m, x1, z1, depth + 1);
      }
      return;
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const dist = Math.hypot(cx, cz);
    if (o.trees && r() < 0.1) {
      for (let i = 0; i < 4; i++) {
        const tx = x0 + 2 + r() * (w - 4), tz = z0 + 2 + r() * (d - 4);
        const s = 0.9 + r() * 0.6;
        trunkItems.push({ matrix: m4(tx, curbH, tz, s, 3 * s, s) });
        treeItems.push({ matrix: m4(tx, curbH + 3.6 * s, tz, 2.6 * s, 2.3 * s, 2.6 * s), color: new THREE.Color('#4f7a38').multiplyScalar(0.8 + r() * 0.4) });
      }
      return;
    }
    const inset = 0.6 + r() * 1.5;
    const floors = o.floors(r, dist);
    const style = o.styles[Math.floor(r() * o.styles.length)];
    const b = styles.get(style)!;
    const uo = Math.floor(r() * 4) / 4, vo = Math.floor(r() * 4) / 4;
    const top = curbH + floors * 3.5;
    addBuilding(b.walls, b.roofs, x0 + inset, z0 + inset, x1 - inset, z1 - inset, curbH - 0.1, top, uo, vo);
    if (floors > 9 && r() < 0.45) {
      const k = 0.18 + r() * 0.12;
      const extra = Math.floor(floors * (0.15 + r() * 0.35));
      addBuilding(b.walls, b.roofs, x0 + inset + w * k, z0 + inset + d * k, x1 - inset - w * k, z1 - inset - d * k, top, top + extra * 3.5, uo, vo);
    }
  };

  for (const [x0, x1] of intervals) {
    for (const [z0, z1] of intervals) {
      // Raised block with sidewalk.
      addBuilding(curbs, curbTops, x0, z0, x1, z1, PLOT_Y - 0.1, curbH, 0, 0);
      const sw = 3.5;
      split(x0 + sw, z0 + sw, x1 - sw, z1 - sw, 0);
      if (o.trees) {
        for (let t = x0 + 6; t < x1 - 4; t += 11 + r() * 4) {
          for (const tz of [z0 + 1.6, z1 - 1.6]) {
            const s = 0.7 + r() * 0.4;
            trunkItems.push({ matrix: m4(t, curbH, tz, s, 3 * s, s) });
            treeItems.push({ matrix: m4(t, curbH + 3.4 * s, tz, 2 * s, 1.9 * s, 2 * s), color: new THREE.Color('#557f3a').multiplyScalar(0.8 + r() * 0.4) });
          }
        }
      }
    }
  }

  const disposables: { dispose(): void }[] = [];
  const emissives: THREE.MeshStandardMaterial[] = [];
  for (const [style, b] of styles) {
    const { map, emissive } = facade(style, o.seed + style.length);
    const wallMat = new THREE.MeshStandardMaterial({
      map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 0,
      roughness: style === 'glass' ? 0.25 : 0.85, metalness: style === 'glass' ? 0.5 : 0,
    });
    emissives.push(wallMat);
    const wm = new THREE.Mesh(b.walls.geometry(), wallMat);
    wm.castShadow = wm.receiveShadow = true;
    const rm = new THREE.Mesh(b.roofs.geometry(), new THREE.MeshStandardMaterial({ color: '#7a7873', roughness: 0.9 }));
    rm.castShadow = rm.receiveShadow = true;
    group.add(wm, rm);
    disposables.push(wm.geometry, rm.geometry, wallMat, rm.material as THREE.Material);
  }
  const curbMesh = new THREE.Mesh(curbs.geometry(), paveMat);
  const curbTopMesh = new THREE.Mesh(curbTops.geometry(), paveMat);
  curbMesh.receiveShadow = curbTopMesh.receiveShadow = true;
  group.add(curbMesh, curbTopMesh);
  disposables.push(curbMesh.geometry, curbTopMesh.geometry, paveMat, ground.geometry, plaza.geometry);

  // Road markings and street lamps.
  const lampHeads: { matrix: THREE.Matrix4 }[] = [];
  const poles: { matrix: THREE.Matrix4 }[] = [];
  const dashes: { matrix: THREE.Matrix4 }[] = [];
  for (const c of lines) {
    for (let t = -o.extent; t < o.extent; t += 9) {
      if (Math.abs(t) < 70 + o.road) continue;
      if (lines.some((l) => Math.abs(l - t) < o.road / 2 + 1)) continue;
      dashes.push({ matrix: m4(c, PLOT_Y - 0.115, t, 0.15, 0.01, 3) });
      dashes.push({ matrix: m4(t, PLOT_Y - 0.115, c, 3, 0.01, 0.15) });
    }
    for (let t = -o.extent; t < o.extent; t += 32) {
      if (lines.some((l) => Math.abs(l - t) < o.road / 2 + 2)) continue;
      for (const side of [-1, 1]) {
        const off = c + side * (o.road / 2 + 0.8);
        for (const [x, z] of [[off, t], [t, off]] as const) {
          poles.push({ matrix: m4(x, curbH + 3.5, z, 0.12, 7, 0.12) });
          lampHeads.push({ matrix: m4(x, curbH + 7, z, 0.6, 0.18, 0.35) });
        }
      }
    }
  }
  const white = new THREE.MeshStandardMaterial({ color: '#d8d8d0', roughness: 0.8 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#3a3c3e', roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#222', emissive: '#ffd9a0', emissiveIntensity: 0 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  group.add(instanced(box, white, dashes, false));
  group.add(instanced(box, poleMat, poles));
  group.add(instanced(box, lampMat, lampHeads, false));
  if (trunkItems.length) {
    group.add(instanced(treeGeo.trunk, new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.95 }), trunkItems));
    group.add(instanced(treeGeo.crown, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), treeItems));
  }
  disposables.push(white, poleMat, lampMat, box);

  return {
    group,
    update: (_t, night) => {
      for (const m of emissives) m.emissiveIntensity = night * 0.55;
      lampMat.emissiveIntensity = night * 6;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildSmallCity(): EnvBuild {
  return buildCity({
    block: 54, road: 12, extent: 620, leaf: 16, seed: 401,
    styles: ['brick', 'stucco', 'office'], trees: true,
    floors: (r) => 2 + Math.floor(r() * 4) + (r() < 0.08 ? 4 : 0),
  });
}

export function buildBigCity(): EnvBuild {
  return buildCity({
    block: 78, road: 20, extent: 950, leaf: 34, seed: 501,
    styles: ['glass', 'office', 'glass'], trees: false,
    floors: (r, dist) => {
      const centre = Math.max(0, 1 - dist / 900);
      return 8 + Math.floor(Math.pow(r(), 1.6) * 50 * (0.4 + centre));
    },
  });
}
