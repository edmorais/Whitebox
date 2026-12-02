import * as THREE from 'three';
import { FACADES, facadeTextures, type FacadeId } from '../../render/facades';
import { addReflective, groundMaterial, reflective, triplanar } from '../../render/materials';
import { rng, texture } from '../../render/textures';
import type { EnvBuild } from './nature';
import { PLOT_Y, instanced, makeTerrain, treeCrowns, treeGeo } from './terrain';

// Procedural cities. Blocks are laid out on a street grid around the building
// plot. Each block is split into lots, and each lot gets a building made from
// an archetype that suits its district: towers downtown, mid-rise blocks in
// midtown, low brick and stucco buildings in the outskirts and the town.

const F = 3.5; // storey height
const GROUND = 4.5; // ground-floor height
const CURB = 0.15;

// ---------------------------------------------------------------------------
// Geometry batches: every facade style collects its faces into one merged mesh.

class Batch {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uvs: number[][], tint: THREE.Color) {
    const pts = [a, b, c, a, c, d];
    const t = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]];
    for (let i = 0; i < 6; i++) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.uv.push(t[i][0], t[i][1]);
      this.col.push(tint.r, tint.g, tint.b);
    }
  }
  get empty() { return this.pos.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const WHITE = new THREE.Color(1, 1, 1);

interface Wall { batch: Batch; tileW: number; tileH: number; uo: number; vo: number; tint: THREE.Color }

/** Four walls of a box, with UVs in facade tiles so windows keep their size. */
function walls(w: Wall, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) {
  const v0 = w.vo, v1 = w.vo + (y1 - y0) / w.tileH;
  const side = (ax: number, az: number, bx: number, bz: number, n: number[]) => {
    const len = Math.hypot(bx - ax, bz - az) / w.tileW;
    w.batch.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, [[w.uo, v0], [w.uo + len, v0], [w.uo + len, v1], [w.uo, v1]], w.tint);
  };
  side(x0, z1, x1, z1, [0, 0, 1]);
  side(x1, z1, x1, z0, [1, 0, 0]);
  side(x1, z0, x0, z0, [0, 0, -1]);
  side(x0, z0, x0, z1, [-1, 0, 0]);
}

function top(b: Batch, x0: number, z0: number, x1: number, z1: number, y: number, tint = WHITE) {
  b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0 / 8, z1 / 8], [x1 / 8, z1 / 8], [x1 / 8, z0 / 8], [x0 / 8, z0 / 8]], tint);
}

/** A solid box: walls in one batch, roof in another. */
function block(w: Wall, roof: Batch, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) {
  walls(w, x0, z0, x1, z1, y0, y1);
  top(roof, x0, z0, x1, z1, y1);
}

/** Round tower walls with a roof disc. */
function cylinder(w: Wall, roof: Batch, cx: number, cz: number, rad: number, y0: number, y1: number, seg = 28) {
  const v0 = w.vo, v1 = w.vo + (y1 - y0) / w.tileH;
  const circ = (2 * Math.PI * rad) / w.tileW;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const p0 = [cx + Math.cos(a0) * rad, cz + Math.sin(a0) * rad];
    const p1 = [cx + Math.cos(a1) * rad, cz + Math.sin(a1) * rad];
    const am = (a0 + a1) / 2;
    const u0 = w.uo + (i / seg) * circ, u1 = w.uo + ((i + 1) / seg) * circ;
    w.batch.quad([p1[0], y0, p1[1]], [p0[0], y0, p0[1]], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [Math.cos(am), 0, Math.sin(am)], [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], w.tint);
    roof.quad([cx, y1, cz], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], [cx, y1, cz], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE);
  }
}

// ---------------------------------------------------------------------------

type District = 'core' | 'mid' | 'outer' | 'town';

interface CityOpts {
  block: number;
  road: number;
  extent: number;
  /** Extra ring of simpler blocks beyond the extent, out to the fog. */
  far: number;
  seed: number;
  district: (dist: number, r: () => number) => District;
  trees: boolean;
  parks: number;
}

interface Ctx {
  r: () => number;
  /** Spatial chunk the next building goes into, so far chunks can be culled. */
  chunk: string;
  /** Far-away building: skip rooftop clutter and crowns. */
  lite: boolean;
  wall: (id: FacadeId, tint?: THREE.Color) => Wall;
  roof: Batch;
  mech: Batch;
  metal: Batch;
  crown: Batch;
  beacons: THREE.Vector3[];
  tanks: THREE.Matrix4[];
}

const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

const GLASS: FacadeId[] = ['glassBlue', 'glassTeal', 'glassBronze', 'glassDark', 'glassSilver'];
const OFFICE: FacadeId[] = ['ribbon', 'office', 'grid', 'limestone', 'deco'];
const HOMES: FacadeId[] = ['brickRed', 'brickBrown', 'stucco', 'residential', 'balcony'];

const STUCCO_TINTS = ['#ffffff', '#f6e7cf', '#f1d9c4', '#e6efe8', '#f2e2b9', '#e9d3cf', '#dfe5ee'].map((c) => new THREE.Color(c));

/** Rooftop clutter: plant rooms, vents, sometimes a water tank. */
function rooftop(c: Ctx, x0: number, z0: number, x1: number, z1: number, y: number, tank: boolean) {
  if (c.lite) return;
  const w = x1 - x0, d = z1 - z0;
  const mechWall: Wall = { batch: c.mech, tileW: 8, tileH: 8, uo: 0, vo: 0, tint: WHITE };
  // parapet
  if (w > 6 && d > 6) {
    const p = 0.25;
    walls(mechWall, x0, z0, x1, z1, y, y + 0.9);
    top(c.mech, x0, z0, x1, z0 + p, y + 0.9);
    top(c.mech, x0, z1 - p, x1, z1, y + 0.9);
    top(c.mech, x0, z0, x0 + p, z1, y + 0.9);
    top(c.mech, x1 - p, z0, x1, z1, y + 0.9);
  }
  const n = Math.floor(c.r() * 3) + (w * d > 300 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const bw = 2 + c.r() * Math.min(8, w * 0.35), bd = 2 + c.r() * Math.min(8, d * 0.35);
    const bx = x0 + 1 + c.r() * Math.max(0.1, w - bw - 2), bz = z0 + 1 + c.r() * Math.max(0.1, d - bd - 2);
    const bh = 1.5 + c.r() * 3;
    block(mechWall, c.mech, bx, bz, bx + bw, bz + bd, y, y + bh);
  }
  if (tank && c.r() < 0.45) {
    const tx = x0 + 2 + c.r() * Math.max(0.1, w - 4), tz = z0 + 2 + c.r() * Math.max(0.1, d - 4);
    c.tanks.push(new THREE.Matrix4().compose(new THREE.Vector3(tx, y, tz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
  }
}

/** Antenna, spire or crown on top of a tall tower. */
function crownFor(c: Ctx, cx: number, cz: number, w: number, d: number, y: number) {
  if (c.lite) return;
  const roll = c.r();
  const metalWall: Wall = { batch: c.metal, tileW: 4, tileH: 4, uo: 0, vo: 0, tint: WHITE };
  if (roll < 0.35) {
    const h = 15 + c.r() * 35;
    block(metalWall, c.metal, cx - 0.3, cz - 0.3, cx + 0.3, cz + 0.3, y, y + h);
    c.beacons.push(new THREE.Vector3(cx, y + h + 0.3, cz));
  } else if (roll < 0.6) {
    // Stepped spire.
    let s = Math.min(w, d) * 0.4, yy = y;
    for (let i = 0; i < 4; i++) {
      const hh = 4 + c.r() * 3;
      block(metalWall, c.metal, cx - s / 2, cz - s / 2, cx + s / 2, cz + s / 2, yy, yy + hh);
      yy += hh;
      s *= 0.6;
    }
    block(metalWall, c.metal, cx - 0.2, cz - 0.2, cx + 0.2, cz + 0.2, yy, yy + 12);
    c.beacons.push(new THREE.Vector3(cx, yy + 12.3, cz));
  } else {
    // Lit crown band, visible at night.
    const crownWall: Wall = { batch: c.crown, tileW: 4, tileH: 4, uo: 0, vo: 0, tint: WHITE };
    walls(crownWall, cx - w / 2 + 0.2, cz - d / 2 + 0.2, cx + w / 2 - 0.2, cz + d / 2 - 0.2, y, y + 2.5);
    c.beacons.push(new THREE.Vector3(cx + w / 2 - 1, y + 3, cz + d / 2 - 1));
  }
}

/** One building on a lot (x0..x1, z0..z1 already inset from the street). */
function building(c: Ctx, district: District, x0: number, z0: number, x1: number, z1: number, base: number) {
  const r = c.r;
  const w = x1 - x0, d = z1 - z0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const uo = Math.floor(r() * 4) / 4, vo = Math.floor(r() * 4) / 4;
  const wallOf = (id: FacadeId, tint?: THREE.Color): Wall => ({ ...c.wall(id, tint), uo, vo });

  if (district === 'town' || district === 'outer') {
    const id = pick(r, HOMES);
    const floors = district === 'town' ? 2 + Math.floor(r() * 3) + (r() < 0.08 ? 2 : 0) : 2 + Math.floor(r() * 4);
    const tint = id === 'stucco' || id === 'residential' ? pick(r, STUCCO_TINTS) : undefined;
    const shopFront = r() < (district === 'town' ? 0.55 : 0.35);
    let y = base;
    if (shopFront) {
      block(wallOf('shop'), c.roof, x0, z0, x1, z1, y, y + GROUND);
      y += GROUND;
    }
    const top = y + floors * F;
    block(wallOf(id, tint), c.roof, x0, z0, x1, z1, y, top);
    // Cornice for masonry.
    if (id === 'brickRed' || id === 'brickBrown' || id === 'stucco') {
      block(wallOf('stone'), c.roof, x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, top, top + 0.5);
      rooftop(c, x0, z0, x1, z1, top + 0.5, true);
    } else rooftop(c, x0, z0, x1, z1, top, district === 'town');
    return;
  }

  if (district === 'mid') {
    const id: FacadeId = r() < 0.65 ? pick(r, OFFICE) : pick<FacadeId>(r, [...GLASS, 'brickBrown', 'balcony']);
    const floors = 5 + Math.floor(r() * 9);
    let y = base;
    block(wallOf(r() < 0.5 ? 'shop' : 'lobby'), c.roof, x0, z0, x1, z1, y, y + GROUND);
    y += GROUND;
    if (r() < 0.45 && floors > 8) {
      // Setback: the upper third steps in.
      const lower = Math.floor(floors * (0.55 + r() * 0.2));
      block(wallOf(id), c.roof, x0, z0, x1, z1, y, y + lower * F);
      const s = Math.min(w, d) * (0.12 + r() * 0.08);
      const y2 = y + lower * F;
      block(wallOf(id), c.roof, x0 + s, z0 + s, x1 - s, z1 - s, y2, y2 + (floors - lower) * F);
      rooftop(c, x0 + s, z0 + s, x1 - s, z1 - s, y2 + (floors - lower) * F, false);
    } else {
      block(wallOf(id), c.roof, x0, z0, x1, z1, y, y + floors * F);
      rooftop(c, x0, z0, x1, z1, y + floors * F, false);
    }
    return;
  }

  // Downtown core.
  const style = pick<FacadeId>(r, [...GLASS, ...GLASS, 'ribbon', 'grid', 'deco', 'limestone']);
  const kind = r();
  const floors = 10 + Math.floor(Math.pow(r(), 1.8) * 34);
  const podium = 3 + Math.floor(r() * 4);
  let y = base;
  if (kind < 0.18 && w > 22 && d > 22) {
    // Round glass tower on a podium.
    block(wallOf('lobby'), c.roof, x0, z0, x1, z1, y, y + GROUND);
    block(wallOf(pick(r, OFFICE)), c.roof, x0, z0, x1, z1, y + GROUND, y + GROUND + podium * F);
    y += GROUND + podium * F;
    rooftop(c, x0, z0, x1, z1, y, false);
    const rad = Math.min(w, d) * (0.3 + r() * 0.1);
    cylinder(wallOf(pick(r, GLASS)), c.roof, cx, cz, rad, y, y + floors * F);
    crownFor(c, cx, cz, rad * 1.2, rad * 1.2, y + floors * F);
  } else if (kind < 0.33 && w > 30) {
    // Twin towers on a shared podium.
    block(wallOf('lobby'), c.roof, x0, z0, x1, z1, y, y + GROUND + podium * F);
    y += GROUND + podium * F;
    rooftop(c, x0, z0, x1, z1, y, false);
    const g = w * 0.12;
    const tw = (w - g) / 2 - 2;
    const f2 = Math.floor(floors * (0.85 + r() * 0.15));
    block(wallOf(style), c.roof, x0 + 1, z0 + 2, x0 + 1 + tw, z1 - 2, y, y + floors * F);
    block(wallOf(style), c.roof, x1 - 1 - tw, z0 + 2, x1 - 1, z1 - 2, y, y + f2 * F);
    crownFor(c, x0 + 1 + tw / 2, cz, tw, d - 4, y + floors * F);
  } else if (kind < 0.62) {
    // Wedding cake: tiers that step in as they rise.
    block(wallOf('lobby'), c.roof, x0, z0, x1, z1, y, y + GROUND);
    y += GROUND;
    const tiers = 2 + Math.floor(r() * 3);
    let left = floors, ix0 = x0, iz0 = z0, ix1 = x1, iz1 = z1;
    for (let t = 0; t < tiers; t++) {
      const f = t === tiers - 1 ? left : Math.max(4, Math.floor(left * (0.35 + r() * 0.25)));
      block(wallOf(style), c.roof, ix0, iz0, ix1, iz1, y, y + f * F);
      y += f * F;
      left -= f;
      const s = Math.min(ix1 - ix0, iz1 - iz0) * (0.1 + r() * 0.08);
      if (t < tiers - 1) rooftop(c, ix0, iz0, ix1, iz1, y, false);
      if (left <= 0) break;
      ix0 += s; iz0 += s; ix1 -= s; iz1 -= s;
    }
    crownFor(c, (ix0 + ix1) / 2, (iz0 + iz1) / 2, ix1 - ix0, iz1 - iz0, y);
  } else {
    // Podium plus slab tower.
    block(wallOf(r() < 0.5 ? 'lobby' : 'shop'), c.roof, x0, z0, x1, z1, y, y + GROUND);
    block(wallOf(pick(r, OFFICE)), c.roof, x0, z0, x1, z1, y + GROUND, y + GROUND + podium * F);
    y += GROUND + podium * F;
    rooftop(c, x0, z0, x1, z1, y, false);
    const k = 0.55 + r() * 0.3;
    const tw = w * (r() < 0.5 ? k : 0.9), td = d * (r() < 0.5 ? 0.9 : k);
    const ox = cx + (r() - 0.5) * (w - tw) * 0.8, oz = cz + (r() - 0.5) * (d - td) * 0.8;
    block(wallOf(style), c.roof, ox - tw / 2, oz - td / 2, ox + tw / 2, oz + td / 2, y, y + floors * F);
    if (floors > 30) crownFor(c, ox, oz, tw, td, y + floors * F);
    else rooftop(c, ox - tw / 2, oz - td / 2, ox + tw / 2, oz + td / 2, y + floors * F, false);
  }
}

// ---------------------------------------------------------------------------

function buildCity(o: CityOpts): EnvBuild {
  const r = rng(o.seed);
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const m4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));

  // Asphalt everywhere, then raised blocks with sidewalks.
  const ground = new THREE.Mesh(makeTerrain(() => PLOT_Y - 0.12, () => new THREE.Color(1, 1, 1), 3200, 60), groundMaterial('asphalt', 6));
  ground.receiveShadow = true;
  group.add(ground);
  const paveMat = triplanar(new THREE.MeshStandardMaterial({ map: texture('paving'), roughness: 0.85, color: '#d8d4cc' }), 4);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(140, 0.12, 140), paveMat);
  plaza.position.y = PLOT_Y - 0.06;
  plaza.receiveShadow = true;
  group.add(plaza);
  disposables.push(ground.geometry, plaza.geometry, paveMat);

  // Street grid, symmetric around the plot.
  const lines: number[] = [];
  for (let p = 70 + o.road / 2; p < o.extent + o.far; p += o.block + o.road) lines.push(p, -p);
  lines.sort((a, b) => a - b);
  // Blocks between the streets. The central interval is the plaza itself; it
  // is kept so the blocks beside the plaza are built, and only the plaza
  // square (central in both directions) stays open.
  const intervals: [number, number][] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i] + o.road / 2, b = lines[i + 1] - o.road / 2;
    if (b - a > 10) intervals.push([a, b]);
  }
  const isPlaza = (a: number, b: number) => a < 0 && b > 0;
  // Street furniture only on streets inside the detailed city.
  const nearLines = lines.filter((l) => Math.abs(l) < o.extent);

  // Facade batches.
  // Batches are split into 400 m chunks so the camera and the sun's shadow
  // camera can skip whole districts they cannot see.
  const CHUNK = 520;
  const facadeBatches = new Map<string, { id: FacadeId; list: Batch[]; variant: number }>();
  // Neighbouring chunks use different window patterns of the same style.
  const chunkVariant = (key: string) => {
    const [a, b] = key.split(',').map(Number);
    return ((a + b) % 2 + 2) % 2;
  };
  const chunkSets = new Map<string, { roof: Batch; mech: Batch; metal: Batch; crown: Batch }>();
  const useChunk = (x: number, z: number) => {
    const key = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let set = chunkSets.get(key);
    if (!set) chunkSets.set(key, (set = { roof: new Batch(), mech: new Batch(), metal: new Batch(), crown: new Batch() }));
    ctx.chunk = key;
    ctx.roof = set.roof;
    ctx.mech = set.mech;
    ctx.metal = set.metal;
    ctx.crown = set.crown;
  };
  const ctx: Ctx = {
    r,
    chunk: '0,0',
    lite: false,
    wall: (id, tint) => {
      const k = id + '|' + ctx.chunk;
      let entry = facadeBatches.get(k);
      if (!entry) facadeBatches.set(k, (entry = { id, list: [new Batch()], variant: chunkVariant(ctx.chunk) }));
      const list = entry.list;
      const s = FACADES[id];
      return { batch: list[Math.floor(r() * list.length)], tileW: s.tileW, tileH: s.tileH, uo: 0, vo: 0, tint: tint ?? WHITE };
    },
    roof: new Batch(),
    mech: new Batch(),
    metal: new Batch(),
    crown: new Batch(),
    beacons: [],
    tanks: [],
  };
  const sidewalks = new Batch();
  const grass = new Batch();
  const trunkItems: { matrix: THREE.Matrix4 }[] = [];
  const crownItems: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const tree = (x: number, y: number, z: number, s: number) => {
    trunkItems.push({ matrix: m4(x, y, z, s, 3.2 * s, s) });
    crownItems.push({ matrix: m4(x, y + 3.8 * s, z, 2.3 * s, 2.1 * s, 2.3 * s, r() * 6), color: new THREE.Color(pick(r, ['#4f7a38', '#5b8640', '#3f6a33', '#6a8a42'])).multiplyScalar(0.8 + r() * 0.35) });
  };

  // Trees, benches and lamps around the plaza, just outside the build volume.
  const plazaLamps: [number, number][] = [];
  for (let t = -60; t <= 60; t += 10) {
    for (const [x, z] of [[t, -65], [t, 65], [-65, t], [65, t]] as [number, number][]) {
      if (Math.abs(t) === 60) continue;
      if (Math.abs(t) % 20 === 0) plazaLamps.push([x, z]);
      else tree(x, 0, z, 0.85 + r() * 0.3);
    }
  }

  const split = (x0: number, z0: number, x1: number, z1: number, leaf: number, depth: number, out: [number, number, number, number][]) => {
    const w = x1 - x0, d = z1 - z0;
    if ((w > leaf * 1.5 || d > leaf * 1.5) && depth < 7) {
      if (w >= d) {
        const m = x0 + w * (0.3 + r() * 0.4);
        split(x0, z0, m, z1, leaf, depth + 1, out);
        split(m, z0, x1, z1, leaf, depth + 1, out);
      } else {
        const m = z0 + d * (0.3 + r() * 0.4);
        split(x0, z0, x1, m, leaf, depth + 1, out);
        split(x0, m, x1, z1, leaf, depth + 1, out);
      }
      return;
    }
    out.push([x0, z0, x1, z1]);
  };

  const curbWall: Wall = { batch: sidewalks, tileW: 4, tileH: 4, uo: 0, vo: 0, tint: WHITE };
  const sw = 4;
  for (const [x0, x1] of intervals) {
    for (const [z0, z1] of intervals) {
      if (isPlaza(x0, x1) && isPlaza(z0, z1)) continue;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const dist = Math.hypot(cx, cz);
      ctx.lite = Math.max(Math.abs(cx), Math.abs(cz)) > o.extent;
      const district = o.district(dist, r);
      // Never a park right beside the gallery: buildings should frame it.
      if (r() < o.parks && dist < o.extent * 0.8 && dist > 200) {
        // Park: lawn inside a sidewalk ring, trees and a path cross.
        block(curbWall, sidewalks, x0, z0, x1, z1, PLOT_Y - 0.1, CURB);
        const g: Wall = { batch: grass, tileW: 4, tileH: 4, uo: 0, vo: 0, tint: WHITE };
        block(g, grass, x0 + sw, z0 + sw, cx - 1.5, cz - 1.5, CURB, CURB + 0.05);
        block(g, grass, cx + 1.5, z0 + sw, x1 - sw, cz - 1.5, CURB, CURB + 0.05);
        block(g, grass, x0 + sw, cz + 1.5, cx - 1.5, z1 - sw, CURB, CURB + 0.05);
        block(g, grass, cx + 1.5, cz + 1.5, x1 - sw, z1 - sw, CURB, CURB + 0.05);
        const n = Math.floor(((x1 - x0) * (z1 - z0)) / 140);
        for (let i = 0; i < n; i++) {
          const tx = x0 + sw + 2 + r() * (x1 - x0 - 2 * sw - 4), tz = z0 + sw + 2 + r() * (z1 - z0 - 2 * sw - 4);
          if (Math.abs(tx - cx) < 3 || Math.abs(tz - cz) < 3) continue;
          tree(tx, CURB, tz, 0.9 + r() * 0.7);
        }
        continue;
      }
      block(curbWall, sidewalks, x0, z0, x1, z1, PLOT_Y - 0.1, CURB);
      const leaf = ctx.lite ? 40 : district === 'core' ? 48 : district === 'mid' ? 38 : district === 'outer' ? 26 : 19;
      const lots: [number, number, number, number][] = [];
      split(x0 + sw, z0 + sw, x1 - sw, z1 - sw, leaf, 0, lots);
      for (const [a, b, c2, d] of lots) {
        // Small gaps between neighbours, larger in the suburbs.
        const gap = district === 'core' ? 1.2 + r() * 2 : district === 'mid' ? 0.4 + r() * 1 : 0.15 + r() * 0.6;
        if (c2 - a < 7 || d - b < 7) continue;
        if (district === 'town' && r() < 0.08) {
          // Garden lot.
          for (let i = 0; i < 3; i++) tree(a + 2 + r() * (c2 - a - 4), CURB, b + 2 + r() * (d - b - 4), 0.8 + r() * 0.5);
          continue;
        }
        useChunk((a + c2) / 2, (b + d) / 2);
        building(ctx, district, a + gap, b + gap, c2 - gap, d - gap, CURB - 0.1);
      }
      if (o.trees && dist < 450) {
        for (let t = x0 + 5; t < x1 - 4; t += 9 + r() * 4) for (const tz of [z0 + 1.5, z1 - 1.5]) tree(t, CURB, tz, 0.65 + r() * 0.35);
        for (let t = z0 + 5; t < z1 - 4; t += 9 + r() * 4) for (const tx of [x0 + 1.5, x1 - 1.5]) tree(tx, CURB, t, 0.65 + r() * 0.35);
      }
    }
  }

  // Materials and meshes for the facades.
  const emissives: THREE.MeshStandardMaterial[] = [];
  const facadeMats = new Map<string, THREE.MeshStandardMaterial>();
  const facadeMat = (id: FacadeId, i: number) => {
    const key = id + ':' + i;
    let mat = facadeMats.get(key);
    if (mat) return mat;
    const spec = FACADES[id];
    const tex = facadeTextures(id, o.seed + i * 13 + id.length);
    mat = new THREE.MeshStandardMaterial({
      map: tex.map, emissiveMap: tex.emissive, emissive: '#ffffff', emissiveIntensity: 0,
      roughnessMap: tex.rough, roughness: 1, metalness: spec.metal * 0.6, vertexColors: true,
    });
    if (spec.metal >= 0.4) addReflective(mat);
    emissives.push(mat);
    facadeMats.set(key, mat);
    disposables.push(mat);
    return mat;
  };
  for (const { id, list, variant } of facadeBatches.values()) {
    list.forEach((b) => {
      if (b.empty) return;
      const mat = facadeMat(id, variant);
      const mesh = new THREE.Mesh(b.geometry(), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      disposables.push(mesh.geometry);
    });
  }
  const plain = (b: Batch, mat: THREE.Material, shadows = true) => {
    if (b.empty) return null;
    const m = new THREE.Mesh(b.geometry(), mat);
    m.castShadow = shadows;
    m.receiveShadow = true;
    group.add(m);
    disposables.push(m.geometry);
    if (!disposables.includes(mat)) disposables.push(mat);
    return m;
  };
  const roofMat = triplanar(new THREE.MeshStandardMaterial({ map: texture('concrete'), color: '#8d8a84', roughness: 0.95, vertexColors: true }), 6);
  const mechMat = triplanar(new THREE.MeshStandardMaterial({ map: texture('concrete'), color: '#a7a49d', roughness: 0.9, vertexColors: true }), 4);
  const metalMat = new THREE.MeshStandardMaterial({ color: '#6c7178', roughness: 0.4, metalness: 0.8, vertexColors: true });
  const crownMat = new THREE.MeshStandardMaterial({ color: '#2a2e33', emissive: '#cfe4ff', emissiveIntensity: 0, roughness: 0.6, vertexColors: true });
  for (const set of chunkSets.values()) {
    plain(set.roof, roofMat);
    plain(set.mech, mechMat);
    plain(set.metal, metalMat);
    plain(set.crown, crownMat, false);
  }
  plain(sidewalks, paveMat);
  plain(grass, triplanar(new THREE.MeshStandardMaterial({ map: texture('detail'), color: '#6f9a4c', roughness: 0.95, vertexColors: true }), 3));

  // Water tanks on town roofs.
  if (ctx.tanks.length) {
    const tank = new THREE.CylinderGeometry(1.4, 1.4, 2.6, 14);
    tank.translate(0, 3.1, 0);
    const legs = new THREE.CylinderGeometry(1.2, 1.2, 1.8, 6, 1, true);
    legs.translate(0, 0.9, 0);
    const cone = new THREE.ConeGeometry(1.55, 1.1, 14);
    cone.translate(0, 4.95, 0);
    const wood = new THREE.MeshStandardMaterial({ color: '#6b513b', roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: '#2f2f30', roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide });
    const items = ctx.tanks.map((matrix) => ({ matrix }));
    group.add(instanced(tank, wood, items), instanced(cone, wood, items), instanced(legs, iron, items));
    disposables.push(tank, legs, cone, wood, iron);
  }

  // Street furniture: markings, crossings, lamps and parked cars.
  const box = new THREE.BoxGeometry(1, 1, 1);
  const paint: { matrix: THREE.Matrix4 }[] = [];
  const poles: { matrix: THREE.Matrix4 }[] = [];
  const heads: { matrix: THREE.Matrix4 }[] = [];
  const pools: { matrix: THREE.Matrix4 }[] = [];
  const bodies: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const cabins: { matrix: THREE.Matrix4 }[] = [];
  const wheels: { matrix: THREE.Matrix4 }[] = [];
  const CAR_COLORS = ['#cfcfcb', '#1d1f22', '#7d8288', '#3a3f45', '#6e1d1d', '#1f3550', '#d9d6cf', '#596b4a', '#a27f2c', '#a9adb1', '#2b2d30', '#8a2c22'];
  const roadY = PLOT_Y - 0.12;
  for (const [x, z] of plazaLamps) {
    poles.push({ matrix: m4(x, 2.5, z, 0.12, 5, 0.12) });
    heads.push({ matrix: m4(x, 5.05, z, 0.45, 0.1, 0.45) });
    pools.push({ matrix: m4(x, 0.01, z, 9, 1, 9) });
  }
  const nearLine = (t: number, pad: number) => lines.some((l) => Math.abs(l - t) < o.road / 2 + pad);
  const half = o.road / 2;
  for (const c of nearLines) {
    for (const axis of [0, 1] as const) {
      const at = (along: number, across: number): [number, number] => (axis === 0 ? [c + across, along] : [along, c + across]);
      // Centre dashes.
      for (let t = -o.extent; t < o.extent; t += 9) {
        if (Math.abs(t) < 70 + o.road || nearLine(t, 4)) continue;
        const [x, z] = at(t, 0);
        paint.push({ matrix: m4(x, roadY + 0.006, z, axis === 0 ? 0.15 : 3, 0.01, axis === 0 ? 3 : 0.15) });
      }
      // Zebra crossings before every junction.
      for (const l of lines) {
        if (Math.abs(l) > o.extent - 10) continue;
        for (const side of [-1, 1]) {
          const t = l + side * (half + 2.2);
          if (Math.abs(t) < 70) continue;
          for (let k = -half + 1; k < half - 0.5; k += 1.1) {
            const [x, z] = at(t, k);
            paint.push({ matrix: m4(x, roadY + 0.006, z, axis === 0 ? 0.55 : 3, 0.01, axis === 0 ? 3 : 0.55) });
          }
        }
      }
      // Lamps on both sides.
      for (let t = -o.extent + 16; t < o.extent; t += 30) {
        if (nearLine(t, 3)) continue;
        for (const side of [-1, 1]) {
          const [x, z] = at(t, side * (half + 0.7));
          const [ax, az] = at(t, side * (half - 0.2));
          const [hx, hz] = at(t, side * (half - 1));
          poles.push({ matrix: m4(x, CURB + 3.5, z, 0.16, 7, 0.16) });
          poles.push({ matrix: m4(ax, CURB + 7, az, axis === 0 ? 1.8 : 0.1, 0.1, axis === 0 ? 0.1 : 1.8) });
          heads.push({ matrix: m4(hx, CURB + 6.93, hz, axis === 0 ? 0.75 : 0.32, 0.1, axis === 0 ? 0.32 : 0.75) });
          pools.push({ matrix: m4(hx, roadY + 0.02, hz, 10, 1, 10) });
        }
      }
      // Parked cars along both curbs, thinning out with distance.
      for (let t = -o.extent; t < o.extent; t += 6.2) {
        if (Math.abs(t) > 520 || nearLine(t, 6) || r() < 0.45) continue;
        const side = r() < 0.5 ? -1 : 1;
        const [x, z] = at(t + (r() - 0.5), side * (half - 1.3));
        const yaw = axis === 0 ? 0 : Math.PI / 2;
        const len = 4 + r() * 0.8;
        const tall = r() < 0.25 ? 1.25 : 1;
        bodies.push({ matrix: m4(x, roadY + 0.38 + 0.3 * tall, z, 1.78, 0.6 * tall, len, yaw), color: new THREE.Color(pick(r, CAR_COLORS)) });
        cabins.push({ matrix: m4(x, roadY + 0.38 + 0.6 * tall + 0.27 * tall, z, 1.58, 0.54 * tall, len * (0.48 + r() * 0.1), yaw) });
        wheels.push({ matrix: m4(x, roadY + 0.3, z, 1.7, 0.6, len * 0.82, yaw) });
      }
    }
  }
  const white = new THREE.MeshStandardMaterial({ color: '#d9d9d2', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#33363a', roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#d9d6cf', emissive: '#ffd59a', emissiveIntensity: 0, roughness: 0.4 });
  const carMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1a1f25', roughness: 0.1, metalness: 0.6 });
  addReflective(carMat);
  addReflective(glassMat);
  // Soft light pools under the lamps at night.
  const poolTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,214,160,0.8)');
    grad.addColorStop(0.3, 'rgba(255,205,150,0.35)');
    grad.addColorStop(0.65, 'rgba(255,198,140,0.08)');
    grad.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false });
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  group.add(instanced(box, white, paint, false));
  group.add(instanced(box, poleMat, poles));
  group.add(instanced(box, lampMat, heads, false));
  const poolMesh = instanced(plane, poolMat, pools, false);
  poolMesh.receiveShadow = false;
  poolMesh.renderOrder = 1;
  group.add(poolMesh);
  group.add(instanced(box, carMat, bodies));
  group.add(instanced(box, glassMat, cabins));
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.8 });
  group.add(instanced(box, tyreMat, wheels));
  disposables.push(tyreMat);
  if (trunkItems.length) {
    const bark = new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.95 });
    const leaves = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    group.add(instanced(treeGeo.trunk, bark, trunkItems), ...treeCrowns(crownItems, leaves, 220));
    disposables.push(bark, leaves);
  }
  // Moving traffic: cars drive along the lanes and wrap around at the edge.
  const movers: { line: number; axis: 0 | 1; dir: 1 | -1; lane: number; speed: number; phase: number; len: number }[] = [];
  const span = Math.min(o.extent, 560);
  for (const c of lines) {
    if (Math.abs(c) > span) continue;
    for (const axis of [0, 1] as const) {
      const n = Math.round(span / 16);
      for (let i = 0; i < n; i++) {
        const dir = r() < 0.5 ? 1 : -1;
        // Drive on the right: the lane sits on the right of the direction of travel.
        const laneOff = o.road >= 16 ? (r() < 0.5 ? 1.8 : 4.6) : 1.9;
        movers.push({ line: c, axis, dir, lane: (axis === 0 ? -dir : dir) * laneOff, speed: 7 + r() * 7, phase: r() * span * 2, len: 4 + r() * 0.8 });
      }
    }
  }
  const moverBodies = new THREE.InstancedMesh(box, carMat, movers.length);
  const moverCabins = new THREE.InstancedMesh(box, glassMat, movers.length);
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff3d6', toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff3020', toneMapped: false });
  const moverHeads = new THREE.InstancedMesh(box, headMat, movers.length);
  const moverTails = new THREE.InstancedMesh(box, tailMat, movers.length);
  movers.forEach((_, i) => moverBodies.setColorAt(i, new THREE.Color(pick(r, CAR_COLORS))));
  for (const m of [moverBodies, moverCabins]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
  for (const m of [moverHeads, moverTails]) m.frustumCulled = false;
  group.add(moverBodies, moverCabins, moverHeads, moverTails);
  disposables.push(headMat, tailMat);
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _m = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const placeMovers = (time: number) => {
    movers.forEach((v, i) => {
      let t = (v.phase + time * v.speed) % (span * 2);
      t = v.dir > 0 ? t - span : span - t;
      const x = v.axis === 0 ? v.line + v.lane : t;
      const z = v.axis === 0 ? t : v.line + v.lane;
      const yaw = v.axis === 0 ? 0 : Math.PI / 2;
      _q.setFromAxisAngle(up, yaw);
      moverBodies.setMatrixAt(i, _m.compose(_p.set(x, roadY + 0.68, z), _q, _s.set(1.78, 0.6, v.len)));
      moverCabins.setMatrixAt(i, _m.compose(_p.set(x, roadY + 1.25, z), _q, _s.set(1.58, 0.54, v.len * 0.52)));
      const fx = v.axis === 0 ? 0 : v.dir * (v.len / 2 + 0.02), fz = v.axis === 0 ? v.dir * (v.len / 2 + 0.02) : 0;
      const ls: [number, number, number] = v.axis === 0 ? [1.4, 0.14, 0.05] : [0.05, 0.14, 1.4];
      moverHeads.setMatrixAt(i, _m.compose(_p.set(x + fx, roadY + 0.72, z + fz), _q.identity(), _s.set(...ls)));
      moverTails.setMatrixAt(i, _m.compose(_p.set(x - fx, roadY + 0.76, z - fz), _q, _s.set(...ls)));
    });
    for (const m of [moverBodies, moverCabins, moverHeads, moverTails]) m.instanceMatrix.needsUpdate = true;
  };
  placeMovers(0);
  if (moverBodies.instanceColor) moverBodies.instanceColor.needsUpdate = true;

  // Red aircraft-warning lights on the tallest towers.
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', toneMapped: false });
  const beaconGeo = new THREE.SphereGeometry(0.45, 8, 6);
  if (ctx.beacons.length) group.add(instanced(beaconGeo, beaconMat, ctx.beacons.map((p) => ({ matrix: m4(p.x, p.y, p.z, 1, 1, 1) })), false));
  disposables.push(box, white, poleMat, lampMat, carMat, glassMat, poolTex, poolMat, plane, beaconMat, beaconGeo);

  return {
    group,
    update: (t, night) => {
      placeMovers(t);
      headMat.color.setRGB(1, 0.95, 0.84).multiplyScalar(0.6 + night * 3.5);
      tailMat.color.setRGB(1, 0.18, 0.1).multiplyScalar(0.5 + night * 2.5);
      for (const m of emissives) m.emissiveIntensity = night * 0.9;
      lampMat.emissiveIntensity = night * 7;
      poolMat.opacity = night * 0.32;
      crownMat.emissiveIntensity = night * 2.2;
      beaconMat.color.setRGB(1, 0.15, 0.08).multiplyScalar(Math.sin(t * 3) > 0.2 ? 4 * (0.3 + night) : 0.15);
    },
    dispose: () => {
      for (const m of emissives) reflective.delete(m);
      reflective.delete(carMat);
      reflective.delete(glassMat);
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildSmallCity(): EnvBuild {
  return buildCity({
    block: 64, road: 12, extent: 640, far: 700, seed: 401, trees: true, parks: 0.08,
    district: (d, r) => (d > 380 && r() < 0.5 ? 'outer' : 'town'),
  });
}

export function buildBigCity(): EnvBuild {
  return buildCity({
    block: 96, road: 20, extent: 980, far: 760, seed: 501, trees: false, parks: 0.08,
    district: (d, r) => {
      const n = d + (r() - 0.5) * 160;
      return n < 340 ? 'core' : n < 640 ? 'mid' : 'outer';
    },
  });
}
