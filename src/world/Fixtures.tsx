import { useFrame, useThree } from '@react-three/fiber';
import * as sfx from '../audio/sfx';
import { easeOutBack, motionOn, settled } from './fx';
import { memo, useEffect, useMemo, useRef, type ReactElement } from 'react';
import * as THREE from 'three';
import { FACE_VEC, faceTangents, faceYaw } from '../core/grid';
import type { Face, Fixture } from '../core/types';
import { kelvinColor } from '../render/materials';
import { useGallery } from '../state/gallery';
import { useStructure } from '../state/structure';
import { useUI, type Quality } from '../state/ui';

export function faceRotation(f: Face): [number, number, number] {
  if (f === 'ny') return [Math.PI / 2, 0, 0];
  if (f === 'py') return [-Math.PI / 2, 0, 0];
  return [0, faceYaw(f), 0];
}

// Geometries built along local +Z (out of the mounting surface).
const G = (() => {
  const zCyl = (r: number, h: number, seg = 24) => {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, h / 2);
    return g;
  };
  const shade = new THREE.CylinderGeometry(0.06, 0.2, 0.24, 28, 1, true);
  shade.rotateX(-Math.PI / 2);
  const bar = new THREE.CylinderGeometry(0.022, 0.022, 1, 14);
  bar.rotateZ(Math.PI / 2);
  return {
    ring: zCyl(0.1, 0.012),
    disc: zCyl(0.07, 0.014),
    canopy: zCyl(0.07, 0.03),
    cord: zCyl(0.004, 1, 6),
    shade,
    bulb: new THREE.SphereGeometry(0.05, 16, 10),
    box: new THREE.BoxGeometry(1, 1, 1),
    bar,
    sconce: new THREE.CylinderGeometry(0.06, 0.06, 0.24, 20),
  };
})();

const white = new THREE.MeshStandardMaterial({ color: '#f3f2ee', roughness: 0.5 });
const dark = new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide });
const brass = new THREE.MeshStandardMaterial({ color: '#b08d4f', roughness: 0.3, metalness: 1 });
const glowCache = new Map<string, THREE.MeshStandardMaterial>();
function glow(kelvin: number, intensity: number) {
  const key = Math.round(kelvin / 50) + ':' + Math.round(intensity * 20);
  let m = glowCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: '#000', emissive: kelvinColor(kelvin), emissiveIntensity: 3 + intensity * 4, roughness: 1, toneMapped: true });
    glowCache.set(key, m);
  }
  return m;
}

export const FixtureMesh = memo(function FixtureMesh({ f, live = false }: { f: Fixture; live?: boolean }) {
  const pop = useRef<THREE.Group>(null);
  const addedAt = useRef(live && settled() && motionOn() ? performance.now() : -1);
  useEffect(() => { if (live && settled()) sfx.lightOn(f.pos); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    if (addedAt.current < 0 || !pop.current) return;
    const t = (performance.now() - addedAt.current) / 380;
    if (t >= 1) { pop.current.scale.setScalar(1); addedAt.current = -1; return; }
    pop.current.scale.setScalar(Math.max(0.001, 0.35 + 0.65 * easeOutBack(Math.max(0, t), 2.2)));
  });
  const g = glow(f.kelvin, f.intensity);
  let body: ReactElement;
  switch (f.kind) {
    case 'downlight':
      body = (
        <>
          <mesh geometry={G.ring} material={white} />
          <mesh geometry={G.disc} material={g} />
        </>
      );
      break;
    case 'panel':
      body = (
        <>
          <mesh geometry={G.box} material={white} position={[0, 0, 0.015]} scale={[0.6, 0.6, 0.03]} />
          <mesh geometry={G.box} material={g} position={[0, 0, 0.031]} scale={[0.56, 0.56, 0.004]} />
        </>
      );
      break;
    case 'pendant': {
      const d = f.drop ?? 1;
      body = (
        <>
          <mesh geometry={G.canopy} material={dark} />
          <mesh geometry={G.cord} material={dark} scale={[1, 1, d - 0.1]} />
          <mesh geometry={G.shade} material={dark} position={[0, 0, d]} castShadow />
          <mesh geometry={G.bulb} material={g} position={[0, 0, d + 0.06]} />
        </>
      );
      break;
    }
    case 'sconce':
      body = (
        <>
          <mesh geometry={G.box} material={dark} position={[0, 0, 0.01]} scale={[0.1, 0.22, 0.02]} />
          <mesh geometry={G.box} material={dark} position={[0, 0, 0.05]} scale={[0.03, 0.03, 0.08]} />
          <mesh geometry={G.sconce} material={white} position={[0, 0, 0.11]} />
          <mesh geometry={G.box} material={g} position={[0, 0.121, 0.11]} scale={[0.1, 0.004, 0.1]} />
          <mesh geometry={G.box} material={g} position={[0, -0.121, 0.11]} scale={[0.1, 0.004, 0.1]} />
        </>
      );
      break;
    case 'picture': {
      const span = f.span ?? 0.6;
      body = (
        <>
          <mesh geometry={G.box} material={brass} position={[0, 0, 0.008]} scale={[0.08, 0.05, 0.016]} />
          <mesh geometry={G.box} material={brass} position={[0, 0.03, 0.15]} scale={[0.015, 0.015, 0.29]} rotation={[-0.2, 0, 0]} />
          <mesh geometry={G.bar} material={brass} position={[0, 0.06, 0.3]} scale={[span, 1, 1]} />
          <mesh geometry={G.box} material={g} position={[0, 0.04, 0.3]} scale={[span * 0.96, 0.004, 0.02]} />
        </>
      );
      break;
    }
    case 'strip': {
      const s: [number, number, number] = f.axis === 0 ? [2, 0.025, 0.012] : [0.025, 2, 0.012];
      body = <mesh geometry={G.box} material={g} position={[0, 0, 0.006]} scale={s} />;
      break;
    }
  }
  return (
    // Fittings share geometry and materials: never dispose them with one light.
    <group position={f.pos} rotation={faceRotation(f.face)} dispose={null}>
      <group ref={pop} scale={addedAt.current >= 0 ? 0.001 : 1}>{body}</group>
    </group>
  );
});

export function Fixtures() {
  const fixtures = useGallery((s) => s.doc.fixtures);
  return (
    <group>
      {fixtures.map((f) => (
        <FixtureMesh key={f.id} f={f} live />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Light pool: a fixed number of real lights, given to the nearest fixtures.
// Every light adds code to every lit shader, and on Windows browsers compile
// shaders through ANGLE/Direct3D, which is slow. So the pool is small, uses
// only spot and point lights (area lights cost several times more), and its
// size never changes while you play, which would force a full recompile.

export const POOL: Record<Quality, { spot: number; point: number }> = {
  low: { spot: 5, point: 2 },
  medium: { spot: 9, point: 4 },
  high: { spot: 14, point: 6 },
};

type LightType = 'spot' | 'point';
const TYPE: Record<Fixture['kind'], LightType> = {
  downlight: 'spot', picture: 'spot', panel: 'spot', strip: 'spot', pendant: 'point', sconce: 'point',
};

const v = (a: [number, number, number]) => new THREE.Vector3(...a);

function applyLight(light: THREE.Light, f: Fixture) {
  const n = v(FACE_VEC[f.face]);
  const p = v(f.pos);
  light.color.copy(kelvinColor(f.kelvin));
  const k = f.intensity;
  if (light instanceof THREE.SpotLight) {
    if (f.kind === 'picture') {
      light.position.copy(p).addScaledVector(n, 0.3).y += 0.03;
      light.target.position.copy(p).addScaledVector(n, 0.02).y -= 0.65 + (f.span ?? 0.6) * 0.3;
      light.angle = 0.85;
      light.penumbra = 0.75;
      light.intensity = 44 * k;
      light.distance = 7;
    } else if (f.kind === 'strip') {
      // Strips sit just inside an edge. A soft, wide spot set back from the
      // edge and aimed ~40° toward it washes the neighbouring surface the way
      // a cove light does.
      const [t1, t2] = faceTangents(f.face);
      const across = v(f.axis === 1 ? t1 : t2);
      const c = p.dot(across);
      const toward = across.clone().multiplyScalar(c - Math.round(c) >= 0 ? -1 : 1);
      light.position.copy(p).addScaledVector(n, 0.05).addScaledVector(toward, -0.35);
      light.target.position.copy(light.position).addScaledVector(n, 1).addScaledVector(toward, 0.85);
      light.angle = 1.05;
      light.penumbra = 1;
      light.intensity = 34 * k;
      light.distance = 12;
    } else if (f.kind === 'panel') {
      light.position.copy(p).addScaledVector(n, 0.04);
      light.target.position.copy(p).addScaledVector(n, 3);
      light.angle = 1.15;
      light.penumbra = 1;
      light.intensity = 42 * k;
      light.distance = 12;
    } else {
      light.position.copy(p).addScaledVector(n, 0.02);
      light.target.position.copy(p).addScaledVector(n, 3);
      light.angle = 0.72;
      light.penumbra = 0.6;
      light.intensity = 125 * k;
      light.distance = 16;
    }
    light.target.updateMatrixWorld();
  } else if (light instanceof THREE.PointLight) {
    if (f.kind === 'pendant') {
      light.position.copy(p).addScaledVector(n, (f.drop ?? 1) + 0.07);
      light.intensity = 24 * k;
      light.distance = 13;
    } else {
      light.position.copy(p).addScaledVector(n, 0.13);
      light.intensity = 16 * k;
      light.distance = 8;
    }
  }
}

export function LightPool() {
  const quality = useUI((s) => s.quality);
  const { camera } = useThree();
  const pool = useMemo(() => {
    const n = POOL[quality];
    return {
      spot: Array.from({ length: n.spot }, () => new THREE.SpotLight('#fff', 0, 10, 0.6, 0.5, 2)),
      point: Array.from({ length: n.point }, () => new THREE.PointLight('#fff', 0, 10, 2)),
    };
  }, [quality]);

  const all = useMemo(() => [...pool.spot, ...pool.point], [pool]);
  useEffect(() => () => all.forEach((l) => l.dispose()), [all]);

  // Each pool light is a slot holding one fixture. Slots fade their light in
  // and out, so re-ranking as the camera moves never makes lights pop.
  type Slot = { id: string | null; w: number; on: boolean };
  const slots = useMemo(() => ({
    spot: pool.spot.map((): Slot => ({ id: null, w: 0, on: false })),
    point: pool.point.map((): Slot => ({ id: null, w: 0, on: false })),
  }), [pool]);
  const state = useMemo(() => ({ t: 0, lastCam: new THREE.Vector3(1e9, 0, 0), lastDir: new THREE.Vector3(), lastRev: -1 }), [pool]);

  useFrame((_, dt) => {
    state.t += dt;
    const rev = useGallery.getState().revision;
    const fixtures = useGallery.getState().doc.fixtures;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const moved = camera.position.distanceToSquared(state.lastCam) > 0.25 || fwd.dot(state.lastDir) < 0.97;
    const edited = rev !== state.lastRev;
    if (edited || (moved && state.t > 0.2)) {
      state.t = 0;
      state.lastRev = rev;
      state.lastCam.copy(camera.position);
      state.lastDir.copy(fwd);
      // Light what you are looking at: rank fixtures by distance to the point at
      // the centre of the screen, while still keeping the ones right next to you.
      const c = camera.position;
      const hit = useStructure.getState().index.raycast([c.x, c.y, c.z], [fwd.x, fwd.y, fwd.z], 40);
      const focus = c.clone().addScaledVector(fwd, Math.max(2, Math.min(hit ? hit.dist : 12, 30)));
      const scored: Record<LightType, { f: Fixture; s: number }[]> = { spot: [], point: [] };
      const tmp = new THREE.Vector3();
      for (const t of ['spot', 'point'] as const) {
        const lit = new Set(slots[t].filter((x) => x.on).map((x) => x.id));
        for (const f of fixtures) {
          if (TYPE[f.kind] !== t) continue;
          tmp.set(f.pos[0] - c.x, f.pos[1] - c.y, f.pos[2] - c.z);
          const d2 = tmp.lengthSq();
          const d = Math.sqrt(d2) || 1;
          const behind = tmp.dot(fwd) / d < -0.2 ? 4 : 1;
          const df2 = (f.pos[0] - focus.x) ** 2 + (f.pos[1] - focus.y) ** 2 + (f.pos[2] - focus.z) ** 2;
          // Lights already on are favoured a little, so they do not flicker at the threshold.
          scored[t].push({ f, s: Math.min(df2, d2 * 2.5) * behind * (lit.has(f.id) ? 0.7 : 1) });
        }
        const want = scored[t].sort((x, y) => x.s - y.s).slice(0, pool[t].length);
        const wantIds = new Set(want.map((x) => x.f.id));
        const byId = new Map(fixtures.map((f) => [f.id, f]));
        // Fade out what is no longer wanted (or no longer exists).
        for (const sl of slots[t]) {
          if (sl.id && (!wantIds.has(sl.id) || !byId.has(sl.id))) sl.on = false;
        }
        // Give each newly wanted fixture a free slot; a fading slot is free once dark.
        const placed = new Set(slots[t].filter((x) => x.id && x.on).map((x) => x.id));
        for (const { f } of want) {
          if (placed.has(f.id)) continue;
          const same = slots[t].findIndex((x) => x.id === f.id);
          let i = same >= 0 ? same : slots[t].findIndex((x) => x.id === null);
          if (i < 0) {
            // Take the dimmest fading slot; its light continues from its current brightness.
            let best = -1;
            slots[t].forEach((x, j) => { if (!x.on && (best < 0 || x.w < slots[t][best].w)) best = j; });
            i = best;
          }
          if (i < 0) continue;
          const sl = slots[t][i];
          if (sl.id !== f.id) sl.w = 0;
          sl.id = f.id;
          sl.on = true;
          placed.add(f.id);
          applyLight(pool[t][i], f);
          pool[t][i].userData.base = pool[t][i].intensity;
        }
        // Edits move or retune lights already in place.
        if (edited) {
          slots[t].forEach((sl, i) => {
            const f = sl.id ? byId.get(sl.id) : undefined;
            if (f) { applyLight(pool[t][i], f); pool[t][i].userData.base = pool[t][i].intensity; }
          });
        }
      }
    }
    // Fade every frame (about half a second each way).
    const k = Math.min(1, dt * 6);
    for (const t of ['spot', 'point'] as const) {
      slots[t].forEach((sl, i) => {
        sl.w += ((sl.on ? 1 : 0) - sl.w) * k;
        if (!sl.on && sl.w < 0.01) { sl.w = 0; sl.id = null; }
        // Unused lights stay in the scene at zero intensity: hiding them
        // would change the light count and recompile every shader.
        pool[t][i].intensity = sl.id ? (pool[t][i].userData.base ?? 0) * sl.w : 0;
      });
    }
  });

  return (
    <group>
      {all.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {pool.spot.map((l, i) => (
        <primitive key={'t' + i} object={l.target} />
      ))}
    </group>
  );
}
