import * as THREE from 'three';
import type { PartMat } from '../core/catalog';
import type { MaterialId } from '../core/types';
import { texture, type TexId } from './textures';
import { lookMaterialUniforms } from './looks';

/**
 * Patch a standard material so its map is projected in world space (triplanar).
 * Every piece then shares one continuous texture: no stretching on trimmed walls
 * and no seams between neighbouring tiles.
 */
export function triplanar<T extends THREE.Material>(mat: T, metresPerTile: number): T {
  const scale = { value: 1 / metresPerTile };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = scale;
    shader.uniforms.uFlatten = lookMaterialUniforms.uFlatten;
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNrm;\nuniform float uTriScale;\nuniform float uFlatten;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec3 bw = pow(abs(normalize(vTriNrm)), vec3(6.0));
          bw /= (bw.x + bw.y + bw.z);
          vec4 tX = texture2D(map, vTriPos.zy * uTriScale);
          vec4 tY = texture2D(map, vTriPos.xz * uTriScale);
          vec4 tZ = texture2D(map, vTriPos.xy * uTriScale);
          // The model look fades textures to plain surfaces (uFlatten = 1).
          diffuseColor *= mix(tX * bw.x + tY * bw.y + tZ * bw.z, vec4(1.0), uFlatten);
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
  /** Strength of reflections at grazing angles; low for matte plaster and brick. */
  specular: number;
}

export const MATERIALS: Record<MaterialId, MatSpec> = {
  plaster: { label: 'Plaster', tex: 'plaster', roughness: 0.92, metalness: 0, tile: 2, specular: 0.2 },
  concrete: { label: 'Concrete', tex: 'concrete', roughness: 0.85, metalness: 0, tile: 3, specular: 0.35 },
  oak: { label: 'Oak', tex: 'oak', roughness: 0.55, metalness: 0, tile: 2, specular: 0.6 },
  walnut: { label: 'Walnut', tex: 'walnut', roughness: 0.5, metalness: 0, tile: 2, specular: 0.6 },
  marble: { label: 'Marble', tex: 'marble', roughness: 0.18, metalness: 0, tile: 2, specular: 1 },
  brick: { label: 'Brick', tex: 'brick', roughness: 0.9, metalness: 0, tile: 2, specular: 0.25 },
  terrazzo: { label: 'Terrazzo', tex: 'terrazzo', roughness: 0.3, metalness: 0, tile: 1.5, specular: 0.85 },
  metal: { label: 'Metal', tex: 'metal', roughness: 0.38, metalness: 0.85, tile: 1, specular: 1 },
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
      opacity: 0.08,
      envMapIntensity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
      specularIntensity: 1,
    });
    addReflective(mat as THREE.MeshPhysicalMaterial);
  } else if (m === 'trim') {
    mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.4 });
  } else if (m === 'fabric' || m === 'leaf' || m === 'bark') {
    // Plain surfaces tinted per part: upholstery, foliage and bark.
    mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: m === 'fabric' ? 0.95 : 0.9, metalness: 0 });
  } else {
    const s = MATERIALS[m];
    mat = triplanar(
      new THREE.MeshPhysicalMaterial({ map: texture(s.tex), roughness: s.roughness, metalness: s.metalness, specularIntensity: s.specular }),
      s.tile,
    );
  }
  cache.set(m, mat);
  return mat;
}

/**
 * Ground material for an environment, world-mapped like the pieces. Matte
 * (Lambert) on purpose: grass and sand have no gloss, and a physically based
 * material shows a wet-looking sheen when you look toward a low sun.
 */
export function groundMaterial(tex: TexId, tile: number): THREE.MeshLambertMaterial {
  const key = 'ground:' + tex + tile;
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshLambertMaterial;
  const mat = triplanar(new THREE.MeshLambertMaterial({ map: texture(tex), vertexColors: true }), tile);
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
