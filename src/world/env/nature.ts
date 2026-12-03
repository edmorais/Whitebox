import * as THREE from 'three';
import { addReflective, groundMaterial, reflective } from '../../render/materials';
import { rng, waterNormals } from '../../render/textures';
import { fbm, plotDistance, ridged, smoothstep } from './noise';
import { PLOT_Y, instanced, lin, lumpy, makeTerrain, treeCrowns, treeGeo } from './terrain';

// Builders for the natural environments. Each returns a THREE.Group plus an
// optional per-frame update (for animated water).

export interface EnvBuild {
  group: THREE.Group;
  update?: (t: number, night: number) => void;
  dispose: () => void;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function mat(pos: [number, number, number], scale: [number, number, number], yaw = 0, tilt = 0) {
  _q.setFromEuler(_e.set(tilt, yaw, tilt * 0.5));
  return new THREE.Matrix4().compose(_p.set(...pos), _q, _s.set(...scale));
}

const foliage = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
const bark = new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.95 });
const rockMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
const rockGeo = lumpy(1, 1, 0.5, 3);

function disposeGroup(g: THREE.Group, keep: THREE.Material[] = []) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !Object.values(treeGeo).includes(m.geometry) && m.geometry !== rockGeo && m.geometry !== tuftGeo && m.geometry !== flowerGeo) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const x of mats) if (!keep.includes(x) && x !== foliage && x !== bark && x !== rockMat && x !== tuftMat) x.dispose();
  });
}

function terrainMesh(height: (x: number, z: number) => number, color: (x: number, z: number, h: number) => THREE.Color, tex: 'detail' | 'ripples', tile: number) {
  const geo = makeTerrain(height, color);
  const mesh = new THREE.Mesh(geo, groundMaterial(tex, tile));
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

interface TreeOpts {
  count: number;
  rMin: number;
  rMax: number;
  seed: number;
  height: (x: number, z: number) => number;
  accept: (x: number, z: number, h: number) => boolean;
  conifer: number;
  greens: string[];
  scale?: [number, number];
}

function forest(o: TreeOpts): THREE.Object3D[] {
  const r = rng(o.seed);
  const trunks: { matrix: THREE.Matrix4 }[] = [];
  const crowns: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const cones: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const [s0, s1] = o.scale ?? [0.8, 1.5];
  let tries = 0;
  while (trunks.length < o.count && tries++ < o.count * 12) {
    const ang = r() * Math.PI * 2;
    const rad = o.rMin + Math.pow(r(), 0.9) * (o.rMax - o.rMin);
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (plotDistance(x, z) < 6) continue;
    const h = o.height(x, z);
    if (!o.accept(x, z, h)) continue;
    // clumps
    if (fbm(x / 70, z / 70, 2, o.seed) < -0.05) continue;
    const s = s0 + r() * (s1 - s0);
    const yaw = r() * 6.28;
    const green = new THREE.Color(o.greens[Math.floor(r() * o.greens.length)]).multiplyScalar(0.85 + r() * 0.3);
    if (r() < o.conifer) {
      const H = 7 * s;
      trunks.push({ matrix: mat([x, h - 0.2, z], [s * 0.8, H * 0.35, s * 0.8], yaw) });
      cones.push({ matrix: mat([x, h + H * 0.2, z], [s * 1.9, H * 0.85, s * 1.9], yaw), color: green });
    } else {
      const H = 4.5 * s;
      trunks.push({ matrix: mat([x, h - 0.2, z], [s, H * 0.6, s], yaw) });
      crowns.push({ matrix: mat([x, h + H * 0.75, z], [2.6 * s, 2.3 * s, 2.6 * s], yaw), color: green });
      if (r() < 0.6) crowns.push({ matrix: mat([x + 1.2 * s, h + H * 0.6, z + 0.6 * s], [1.7 * s, 1.5 * s, 1.7 * s], yaw), color: green.clone().multiplyScalar(0.92) });
    }
  }
  return [
    instanced(treeGeo.trunk, bark, trunks),
    ...treeCrowns(crowns, foliage),
    instanced(treeGeo.cone, foliage, cones),
  ];
}

function rocks(count: number, seed: number, place: (r: () => number) => [number, number, number, number] | null, tint: string[]) {
  const r = rng(seed);
  const items: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  let tries = 0;
  while (items.length < count && tries++ < count * 10) {
    const pl = place(r);
    if (!pl) continue;
    const [x, y, z, s] = pl;
    items.push({
      matrix: mat([x, y + s * 0.2, z], [s * (0.8 + r() * 0.6), s * (0.5 + r() * 0.4), s * (0.8 + r() * 0.6)], r() * 6.28, (r() - 0.5) * 0.4),
      color: new THREE.Color(tint[Math.floor(r() * tint.length)]),
    });
  }
  return instanced(rockGeo, rockMat, items);
}

// ---------------------------------------------------------------------------

const tuftGeo = (() => {
  // Three crossed blades, wider at the base.
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.22, 1, 3, 1, true);
    g.translate(0, 0.5, 0);
    g.rotateY((i / 3) * Math.PI);
    blades.push(g);
  }
  const pos: number[] = [];
  for (const b of blades) {
    const nb = b.toNonIndexed();
    pos.push(...(nb.attributes.position.array as Float32Array));
    nb.dispose();
    b.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();
const tuftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, side: THREE.DoubleSide });
const flowerGeo = new THREE.IcosahedronGeometry(0.09, 0);

/** Grass tufts and wildflowers around the plot, where the camera is close enough to see them. */
function meadowScatter(height: (x: number, z: number) => number): THREE.Object3D[] {
  const r = rng(77);
  const tufts: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const flowers: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const greens = ['#5f8f3a', '#6f9c42', '#7da84a', '#8aa552', '#59843a'];
  const petals = ['#f4f1e6', '#f2d24a', '#d9583f', '#b58fd6', '#f0b0c8'];
  for (let i = 0; i < 9000; i++) {
    const a = r() * 6.28;
    const rad = 64 + Math.pow(r(), 1.6) * 220;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (plotDistance(x, z) < 1) continue;
    const patch = fbm(x / 18, z / 18, 2, 3);
    if (patch < -0.15) continue;
    const y = height(x, z);
    const s = 0.35 + r() * 0.55;
    tufts.push({ matrix: mat([x, y - 0.05, z], [s, s * (0.7 + r() * 0.8), s], r() * 6.28), color: new THREE.Color(greens[Math.floor(r() * greens.length)]).multiplyScalar(0.8 + r() * 0.35) });
    if (patch > 0.18 && r() < 0.5) {
      const fx = x + (r() - 0.5) * 1.2, fz = z + (r() - 0.5) * 1.2;
      const fs = 0.8 + r() * 0.6;
      flowers.push({ matrix: mat([fx, height(fx, fz) + 0.32 + r() * 0.2, fz], [fs, fs * 0.7, fs]), color: new THREE.Color(petals[Math.floor(r() * petals.length)]) });
    }
  }
  return [instanced(tuftGeo, tuftMat, tufts, false), instanced(flowerGeo, tuftMat, flowers, false)];
}

export function buildMeadow(): EnvBuild {
  const height = (x: number, z: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return PLOT_Y;
    const r = Math.hypot(x, z);
    const near = fbm(x / 45, z / 45, 3, 2) * 1.2 * smoothstep(0, 30, d);
    const hills = (fbm(x / 230, z / 230, 4, 1) * 0.5 + 0.5) * 26 * smoothstep(10, 160, d);
    const mtn = Math.pow(ridged(x / 520, z / 520, 5, 3), 2.2) * 330 * smoothstep(420, 1300, r);
    return PLOT_Y + near + hills + mtn;
  };
  const color = (x: number, z: number, h: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return lin('#76a04c').lerp(lin('#8db35c'), fbm(x / 9, z / 9, 2, 4) * 0.5 + 0.5).lerp(lin('#6c9443'), Math.max(0, fbm(x / 31, z / 31, 2, 8)) * 0.6);
    const n = fbm(x / 60, z / 60, 3, 5) * 0.5 + 0.5;
    const dry = Math.max(0, fbm(x / 140, z / 140, 3, 9));
    const c = lin('#5a8a36').lerp(lin('#86a048'), n).lerp(lin('#a8a25a'), dry * 0.7);
    if (h > 90) c.lerp(lin('#7d7a72'), smoothstep(90, 160, h));
    if (h > 230) c.lerp(lin('#f2f4f6'), smoothstep(230, 280, h));
    return c;
  };
  const group = new THREE.Group();
  group.add(terrainMesh(height, color, 'detail', 3));
  forest({
    count: 1500, rMin: 85, rMax: 900, seed: 11, height,
    accept: (_x, _z, h) => h < 110, conifer: 0.3,
    greens: ['#4d7a35', '#5d8a3a', '#3f6b30', '#6b8f3e', '#35592b'],
  }).forEach((o) => group.add(o));
  group.add(rocks(140, 5, (r) => {
    const a = r() * 6.28, rad = 80 + r() * 500;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    return [x, height(x, z), z, 0.6 + r() * 2.2];
  }, ['#9a958c', '#86827a', '#a9a49a']));
  meadowScatter(height).forEach((o) => group.add(o));
  return { group, dispose: () => disposeGroup(group) };
}

// ---------------------------------------------------------------------------

const WATER_Y = -0.6;

function water(color: string): { mesh: THREE.Mesh; update: (t: number) => void } {
  const n = waterNormals();
  n.repeat.set(220, 220);
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.2, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.55, 0.55),
    envMapIntensity: 0.85, specularIntensity: 0.5,
  });
  addReflective(m);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = WATER_Y;
  mesh.receiveShadow = true;
  return {
    mesh,
    update: (t) => {
      n.offset.set(t * 0.004, t * 0.0025);
    },
  };
}

export function buildCoast(): EnvBuild {
  const shore = (x: number) => -112 + fbm(x / 160, 0.5, 3, 8) * 26;
  const height = (x: number, z: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return PLOT_Y;
    const s = z - shore(x);
    if (s < 0) return -0.95 + s * 0.05 - Math.max(0, -s - 30) * 0.08;
    const beach = (1 - smoothstep(0, 32, s)) * 0.92;
    const dunes = fbm(x / 25, z / 25, 3, 3) * 0.6 * smoothstep(4, 20, s) * (1 - smoothstep(30, 60, s));
    const hills = (fbm(x / 260, z / 260, 4, 2) * 0.5 + 0.5) * 70 * smoothstep(90, 600, z);
    const cliffs = Math.pow(ridged(x / 180, z / 180, 3, 6), 3) * 40 * smoothstep(250, 700, Math.abs(x)) * smoothstep(-60, 30, s);
    return PLOT_Y - beach + dunes * smoothstep(0, 20, d) + hills + cliffs;
  };
  const color = (x: number, z: number, h: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return lin('#88a65c').lerp(lin('#97b46a'), fbm(x / 9, z / 9, 2, 4) * 0.5 + 0.5);
    const s = z - shore(x);
    if (s < 3) return lin('#9e8f6e');
    const sand = lin('#d8c49c').lerp(lin('#e6d6b2'), fbm(x / 20, z / 20, 2, 1) * 0.5 + 0.5);
    const grass = lin('#7c9a4e').lerp(lin('#a0a45c'), fbm(x / 50, z / 50, 2, 7) * 0.5 + 0.5);
    const c = sand.lerp(grass, smoothstep(22, 40, s + fbm(x / 30, z / 30, 2, 9) * 10));
    if (h > 25) c.lerp(lin('#8a8478'), smoothstep(25, 60, h) * 0.7);
    return c;
  };
  const group = new THREE.Group();
  group.add(terrainMesh(height, color, 'detail', 3));
  const w = water('#0a3a4c');
  group.add(w.mesh);
  forest({
    count: 700, rMin: 90, rMax: 800, seed: 21, height,
    accept: (x, z, h) => z - shore(x) > 45 && h < 80, conifer: 0.55,
    greens: ['#4f6e35', '#5b7a3c', '#3f5e2e'], scale: [0.9, 1.6],
  }).forEach((o) => group.add(o));
  group.add(rocks(220, 9, (r) => {
    const x = (r() - 0.5) * 1400;
    const s = r() * 14 - 6;
    const z = shore(x) + s;
    if (plotDistance(x, z) < 4) return null;
    return [x, height(x, z), z, 0.8 + r() * 2.8];
  }, ['#6f6a62', '#7d776d', '#5d5953']));
  return {
    group,
    update: (t) => w.update(t),
    dispose: () => {
      reflective.delete(w.mesh.material as THREE.MeshPhysicalMaterial);
      disposeGroup(group);
    },
  };
}

// ---------------------------------------------------------------------------

export function buildDesert(): EnvBuild {
  const mesaField = (x: number, z: number) => fbm(x / 420, z / 420, 3, 9);
  const height = (x: number, z: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return PLOT_Y;
    const r = Math.hypot(x, z);
    const dunes = Math.pow(ridged(x / 95 + z / 300, z / 70, 3, 4), 2) * 13 * smoothstep(0, 90, d);
    const swell = fbm(x / 300, z / 300, 3, 5) * 10 * smoothstep(40, 200, d);
    const m = mesaField(x, z);
    const mesa = smoothstep(0.18, 0.24, m) * (85 + fbm(x / 90, z / 90, 2, 3) * 8) * smoothstep(280, 600, r);
    return PLOT_Y + dunes + swell + mesa;
  };
  const color = (x: number, z: number, h: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return lin('#cfae7e').lerp(lin('#c6a474'), fbm(x / 8, z / 8, 2, 4) * 0.5 + 0.5);
    const n = fbm(x / 70, z / 70, 3, 5) * 0.5 + 0.5;
    const c = lin('#d8b07a').lerp(lin('#e4c08c'), n);
    if (h > 18) {
      const band = Math.sin(h * 0.45) * 0.5 + 0.5;
      const rock = lin('#a45f3c').lerp(lin('#c98a5a'), band);
      c.lerp(rock, smoothstep(18, 30, h));
    }
    return c;
  };
  const group = new THREE.Group();
  group.add(terrainMesh(height, color, 'ripples', 2.5));

  // Saguaro-style cacti: a trunk and up to two arms.
  const r = rng(31);
  const cactusMat = new THREE.MeshStandardMaterial({ color: '#58703f', roughness: 0.8 });
  const stem = new THREE.CapsuleGeometry(0.25, 1, 4, 8);
  stem.translate(0, 0.5, 0);
  const parts: { matrix: THREE.Matrix4 }[] = [];
  for (let i = 0; i < 260; i++) {
    const a = r() * 6.28, rad = 80 + r() * 600;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const h = height(x, z);
    if (h > 14) continue;
    const s = 0.8 + r() * 0.9;
    const H = 3 + r() * 3;
    parts.push({ matrix: mat([x, h - 0.3, z], [s, H * s, s]) });
    for (const side of [-1, 1]) {
      if (r() < 0.35) continue;
      const ay = h + (1.2 + r() * 1.5) * s;
      const ax = x + side * 0.55 * s;
      parts.push({ matrix: mat([ax, ay - 0.2, z], [s * 0.75, 0.25 * s, s * 0.75], 0, 0) });
      parts.push({ matrix: mat([ax + side * 0.1 * s, ay, z], [s * 0.75, (1 + r()) * s, s * 0.75]) });
    }
  }
  group.add(instanced(stem, cactusMat, parts));

  // Dry shrubs.
  const shrubs: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  for (let i = 0; i < 700; i++) {
    const a = r() * 6.28, rad = 72 + r() * 500;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const h = height(x, z);
    if (h > 16) continue;
    const s = 0.4 + r() * 0.7;
    shrubs.push({ matrix: mat([x, h + 0.1, z], [s, s * 0.6, s], r() * 6), color: new THREE.Color(r() < 0.5 ? '#7d7a4a' : '#8f8257') });
  }
  group.add(instanced(treeGeo.crownFar, foliage, shrubs, false));
  group.add(rocks(260, 13, (rr) => {
    const a = rr() * 6.28, rad = 75 + rr() * 700;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    return [x, height(x, z), z, 0.5 + rr() * 3];
  }, ['#a76c48', '#b88456', '#8e5a3d']));
  return { group, dispose: () => disposeGroup(group) };
}

// ---------------------------------------------------------------------------

/** Centre and radius of the frozen tarn in the alpine valley. */
const TARN = { x: -235, z: 185, r: 62 };
const ICE_Y = -0.5;

export function buildAlpine(): EnvBuild {
  const tarnDist = (x: number, z: number) => Math.hypot((x - TARN.x) * 0.8, z - TARN.z) + fbm(x / 40, z / 40, 2, 21) * 18;
  const height = (x: number, z: number) => {
    const d = plotDistance(x, z);
    if (d <= 0) return PLOT_Y;
    const r = Math.hypot(x, z);
    // Soft snow drifts near the plot, a valley floor that rises toward the range, then the peaks.
    const drifts = (fbm(x / 30, z / 30, 3, 4) * 0.5 + 0.5) * 1.1 * smoothstep(0, 25, d);
    const valley = Math.pow(smoothstep(40, 700, d), 1.6) * 150;
    const slopes = (fbm(x / 180, z / 180, 4, 7) * 0.5 + 0.5) * 60 * smoothstep(30, 300, d);
    const peaks = Math.pow(ridged(x / 380, z / 380, 6, 12), 2.6) * 950 * smoothstep(380, 1100, r);
    const h = PLOT_Y + drifts + valley + slopes + peaks;
    // The tarn sits in a basin below the ice.
    const basin = 1 - smoothstep(TARN.r - 12, TARN.r + 28, tarnDist(x, z));
    return h + (ICE_Y - 1.6 - h) * basin;
  };
  const slopeAt = (x: number, z: number) => {
    const e = 3 + Math.hypot(x, z) * 0.02;
    return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
  };
  const color = (x: number, z: number, h: number) => {
    const snow = lin('#eef2f7').lerp(lin('#dde6f0'), fbm(x / 14, z / 14, 2, 3) * 0.5 + 0.5);
    if (plotDistance(x, z) <= 0) return snow;
    if (tarnDist(x, z) < TARN.r + 4) return snow.lerp(lin('#c8d6e2'), 0.4);
    const rock = lin('#5c5853').lerp(lin('#7b756c'), fbm(x / 40, z / 40, 2, 5) * 0.5 + 0.5);
    // Steep faces shed their snow; ledges and gullies keep it.
    const bare = smoothstep(0.55, 1.05, slopeAt(x, z) + fbm(x / 60, z / 60, 2, 9) * 0.3);
    const c = snow.clone().lerp(rock, bare);
    // Below the tree line the snow is trodden and patchy under the pines.
    const low = 1 - smoothstep(90, 170, h);
    c.lerp(lin('#bfc9cf'), low * smoothstep(0.05, 0.45, fbm(x / 50, z / 50, 2, 11)) * 0.45);
    return c;
  };

  const group = new THREE.Group();
  group.add(terrainMesh(height, color, 'detail', 3));

  // Clear ice on the tarn: a still mirror for the peaks and the sky.
  const n = waterNormals();
  n.repeat.set(160, 160);
  const ice = new THREE.MeshPhysicalMaterial({
    color: '#cfe0ea', roughness: 0.1, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.08, 0.08),
    envMapIntensity: 0.95, specularIntensity: 1,
  });
  addReflective(ice);
  const iceMesh = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), ice);
  iceMesh.rotation.x = -Math.PI / 2;
  iceMesh.position.y = ICE_Y;
  iceMesh.receiveShadow = true;
  group.add(iceMesh);

  forest({
    count: 2600, rMin: 78, rMax: 1000, seed: 41, height,
    accept: (x, z, h) => h < 190 && h > ICE_Y && slopeAt(x, z) < 0.7 && tarnDist(x, z) > TARN.r + 6,
    conifer: 1,
    greens: ['#28402d', '#2f4a33', '#355238', '#223826', '#3d5a40'],
    scale: [0.9, 1.9],
  }).forEach((o) => group.add(o));
  group.add(rocks(200, 17, (r) => {
    const a = r() * 6.28, rad = 75 + r() * 650;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (tarnDist(x, z) < TARN.r + 2) return null;
    return [x, height(x, z) - 0.3, z, 0.6 + r() * 3];
  }, ['#6e6a64', '#7f7a72', '#5c5852']));
  return {
    group,
    dispose: () => {
      reflective.delete(ice);
      disposeGroup(group);
    },
  };
}
