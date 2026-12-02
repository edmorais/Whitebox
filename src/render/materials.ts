import * as THREE from 'three';
import type { PartMat } from '../core/catalog';
import type { MaterialId } from '../core/types';
import { texture, type TexId } from './textures';

/**
 * Patch a standard material so its map is projected in world space (triplanar).
 * Every piece then shares one continuous texture: no stretching on trimmed walls
 * and no seams between neighbouring tiles.
 */
export function triplanar<T extends THREE.MeshStandardMaterial>(mat: T, metresPerTile: number): T {
  const scale = { value: 1 / metresPerTile };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = scale;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNrm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 tp = vec4(transformed, 1.0);
          vec3 tn = objectNormal;
          #ifdef USE_INSTANCING
            tp = instanceMatrix * tp;
            tn = mat3(instanceMatrix) * tn;
          #endif
          vTriPos = (modelMatrix * tp).xyz;
          vTriNrm = normalize(mat3(modelMatrix) * tn);
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNrm;\nuniform float uTriScale;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec3 bw = pow(abs(normalize(vTriNrm)), vec3(6.0));
          bw /= (bw.x + bw.y + bw.z);
          vec4 tX = texture2D(map, vTriPos.zy * uTriScale);
          vec4 tY = texture2D(map, vTriPos.xz * uTriScale);
          vec4 tZ = texture2D(map, vTriPos.xy * uTriScale);
          diffuseColor *= tX * bw.x + tY * bw.y + tZ * bw.z;
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => 'triplanar';
  return mat;
}

interface MatSpec {
  label: string;
  tex: TexId;
  roughness: number;
  metalness: number;
  tile: number;
}

export const MATERIALS: Record<MaterialId, MatSpec> = {
  plaster: { label: 'Plaster', tex: 'plaster', roughness: 0.92, metalness: 0, tile: 2 },
  concrete: { label: 'Concrete', tex: 'concrete', roughness: 0.85, metalness: 0, tile: 3 },
  oak: { label: 'Oak', tex: 'oak', roughness: 0.55, metalness: 0, tile: 2 },
  walnut: { label: 'Walnut', tex: 'walnut', roughness: 0.5, metalness: 0, tile: 2 },
  marble: { label: 'Marble', tex: 'marble', roughness: 0.18, metalness: 0, tile: 2 },
  brick: { label: 'Brick', tex: 'brick', roughness: 0.9, metalness: 0, tile: 2 },
  terrazzo: { label: 'Terrazzo', tex: 'terrazzo', roughness: 0.3, metalness: 0, tile: 1.5 },
  metal: { label: 'Metal', tex: 'metal', roughness: 0.38, metalness: 0.85, tile: 1 },
};

export const MATERIAL_ORDER: MaterialId[] = ['plaster', 'concrete', 'oak', 'walnut', 'marble', 'brick', 'terrazzo', 'metal'];

export const SWATCHES = [
  '#ffffff', '#f4f1ea', '#e9e4da', '#d8d2c8', '#b9b5ae', '#8a8781', '#4a4845', '#232221',
  '#f2e6d0', '#e8d0b0', '#c9a27a', '#8e5f3f', '#d9c7c1', '#b76e5c', '#7d2e2a', '#4d1f24',
  '#dfe6dc', '#a9b89b', '#5b6e4d', '#2f4034', '#d6e2ea', '#8fa8bb', '#3b5772', '#1e2b3c',
];

const cache = new Map<string, THREE.Material>();

/**
 * Materials that should mirror the sky at full strength (water, glass).
 * They get the environment map assigned directly, because a scene-wide
 * environment intensity would otherwise override their own.
 */
export const reflective = new Set<THREE.MeshStandardMaterial>();
let currentEnv: THREE.Texture | null = null;
export function setReflectiveEnv(tex: THREE.Texture | null) {
  currentEnv = tex;
  for (const m of reflective) {
    const was = m.envMap;
    m.envMap = tex;
    if (!was !== !tex) m.needsUpdate = true;
  }
}
export function addReflective(m: THREE.MeshStandardMaterial) {
  reflective.add(m);
  m.envMap = currentEnv;
  m.needsUpdate = true;
}

export function partMaterial(m: PartMat): THREE.Material {
  let mat = cache.get(m);
  if (mat) return mat;
  if (m === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.12,
      envMapIntensity: 1.2,
      depthWrite: false,
      side: THREE.DoubleSide,
      specularIntensity: 1,
    });
    addReflective(mat as THREE.MeshPhysicalMaterial);
  } else if (m === 'trim') {
    mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.4 });
  } else {
    const s = MATERIALS[m];
    mat = triplanar(
      new THREE.MeshStandardMaterial({ map: texture(s.tex), roughness: s.roughness, metalness: s.metalness }),
      s.tile,
    );
  }
  cache.set(m, mat);
  return mat;
}

/** Ground material for an environment, world-mapped like the pieces. */
export function groundMaterial(tex: TexId, tile: number, roughness = 0.95): THREE.MeshStandardMaterial {
  const key = 'ground:' + tex + tile;
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshStandardMaterial;
  const mat = triplanar(new THREE.MeshStandardMaterial({ map: texture(tex), roughness, vertexColors: true }), tile);
  mat.customProgramCacheKey = () => 'triplanar-ground';
  cache.set(key, mat);
  return mat;
}

/** Colour of black-body light at a temperature in kelvin (Tanner Helland's fit). */
export function kelvinColor(k: number): THREE.Color {
  const t = k / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}
