import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, type ReactElement } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { FACE_VEC, faceTangents, faceYaw } from '../core/grid';
import type { Face, Fixture } from '../core/types';
import { kelvinColor } from '../render/materials';
import { useGallery } from '../state/gallery';
import { useUI, type Quality } from '../state/ui';

RectAreaLightUniformsLib.init();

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

export const FixtureMesh = memo(function FixtureMesh({ f }: { f: Fixture }) {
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
    <group position={f.pos} rotation={faceRotation(f.face)}>
      {body}
    </group>
  );
});

export function Fixtures() {
  const fixtures = useGallery((s) => s.doc.fixtures);
  return (
    <group>
      {fixtures.map((f) => (
        <FixtureMesh key={f.id} f={f} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Light pool: a fixed number of real lights, given to the nearest fixtures.
// Keeping the count fixed avoids shader recompiles as fixtures come and go.

const POOL: Record<Quality, { spot: number; point: number; rect: number }> = {
  low: { spot: 6, point: 4, rect: 4 },
  medium: { spot: 10, point: 7, rect: 8 },
  high: { spot: 16, point: 10, rect: 14 },
};

type LightType = 'spot' | 'point' | 'rect';
const TYPE: Record<Fixture['kind'], LightType> = {
  downlight: 'spot', picture: 'spot', pendant: 'point', sconce: 'point', panel: 'rect', strip: 'rect',
};

const v = (a: [number, number, number]) => new THREE.Vector3(...a);

function applyLight(light: THREE.Light, f: Fixture) {
  const n = v(FACE_VEC[f.face]);
  const p = v(f.pos);
  const color = kelvinColor(f.kelvin);
  light.color.copy(color);
  const k = f.intensity;
  if (light instanceof THREE.SpotLight) {
    if (f.kind === 'picture') {
      light.position.copy(p).addScaledVector(n, 0.3).y += 0.03;
      light.target.position.copy(p).addScaledVector(n, 0.02).y -= 0.65 + (f.span ?? 0.6) * 0.3;
      light.angle = 0.85;
      light.penumbra = 0.75;
      light.intensity = 36 * k;
      light.distance = 7;
    } else {
      light.position.copy(p).addScaledVector(n, 0.02);
      light.target.position.copy(p).addScaledVector(n, 3);
      light.angle = 0.72;
      light.penumbra = 0.6;
      light.intensity = 100 * k;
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
  } else if (light instanceof THREE.RectAreaLight) {
    const [t1, t2] = faceTangents(f.face);
    const along = v(f.kind === 'strip' && f.axis === 1 ? t2 : t1);
    let emit = n.clone();
    let pos = p.clone().addScaledVector(n, 0.034);
    if (f.kind === 'strip') {
      // Strips sit just inside an edge. Aim them ~40° toward that edge and move
      // the emitter off it a little, so they wash the neighbouring surface
      // like a cove light instead of only grazing it.
      const across = v(f.axis === 1 ? t1 : t2);
      const c = p.dot(across);
      const e = c - Math.round(c);
      const toward = across.clone().multiplyScalar(e >= 0 ? -1 : 1);
      emit = n.clone().add(toward.clone().multiplyScalar(0.85)).normalize();
      pos = p.clone().addScaledVector(n, 0.03).addScaledVector(toward, -0.18);
    }
    const z = emit.clone().negate();
    const y = new THREE.Vector3().crossVectors(z, along).normalize();
    light.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, y, z));
    light.position.copy(pos);
    if (f.kind === 'strip') {
      light.width = 2;
      light.height = 0.05;
      light.intensity = 120 * k;
    } else {
      light.width = 0.56;
      light.height = 0.56;
      light.intensity = 45 * k;
    }
  }
  light.visible = true;
}

export function LightPool() {
  const quality = useUI((s) => s.quality);
  const { camera } = useThree();
  const pool = useMemo(() => {
    const n = POOL[quality];
    const make = (t: LightType): THREE.Light => {
      if (t === 'spot') {
        const s = new THREE.SpotLight('#fff', 0, 10, 0.6, 0.5, 2);
        return s;
      }
      if (t === 'point') return new THREE.PointLight('#fff', 0, 10, 2);
      return new THREE.RectAreaLight('#fff', 0, 1, 1);
    };
    return {
      spot: Array.from({ length: n.spot }, () => make('spot')),
      point: Array.from({ length: n.point }, () => make('point')),
      rect: Array.from({ length: n.rect }, () => make('rect')),
    };
  }, [quality]);

  const all = useMemo(() => [...pool.spot, ...pool.point, ...pool.rect], [pool]);
  useEffect(() => () => all.forEach((l) => l.dispose()), [all]);

  const state = useMemo(() => ({ t: 0, lastCam: new THREE.Vector3(1e9, 0, 0), lastRev: -1, assigned: new Map<THREE.Light, string>() }), [pool]);

  useFrame((_, dt) => {
    state.t += dt;
    const rev = useGallery.getState().revision;
    const moved = camera.position.distanceToSquared(state.lastCam) > 0.25;
    if (!(rev !== state.lastRev || (moved && state.t > 0.2))) return;
    state.t = 0;
    state.lastRev = rev;
    state.lastCam.copy(camera.position);
    const fixtures = useGallery.getState().doc.fixtures;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const scored: Record<LightType, { f: Fixture; s: number }[]> = { spot: [], point: [], rect: [] };
    const tmp = new THREE.Vector3();
    for (const f of fixtures) {
      tmp.set(f.pos[0] - camera.position.x, f.pos[1] - camera.position.y, f.pos[2] - camera.position.z);
      const d2 = tmp.lengthSq();
      const behind = tmp.dot(fwd) < -2 ? 2.5 : 1;
      scored[TYPE[f.kind]].push({ f, s: d2 * behind });
    }
    for (const t of ['spot', 'point', 'rect'] as const) {
      const list = scored[t].sort((a, b) => a.s - b.s);
      pool[t].forEach((light, i) => {
        const item = list[i];
        if (!item) {
          light.intensity = 0;
          light.visible = true;
          return;
        }
        applyLight(light, item.f);
      });
    }
  });

  return (
    <group>
      {all.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {pool.spot.map((l, i) => (
        <primitive key={'t' + i} object={(l as THREE.SpotLight).target} />
      ))}
    </group>
  );
}
