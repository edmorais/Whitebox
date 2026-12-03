import * as THREE from 'three';
import { PIECES, PIECE_ORDER, partsFor, type PartMat } from '../core/catalog';
import type { PieceKind } from '../core/types';
import { partMatrix, unitGeometry } from './geometry';

/**
 * Small 3D pictures of every piece for the toolbar, rendered once in a
 * throwaway WebGL context, then kept as image URLs. Plain colours stand in for
 * the textured materials: at this size they read better and cost nothing to
 * compile.
 */

const COLORS: Record<PartMat, string> = {
  plaster: '#ece8e0', concrete: '#b9b5ad', oak: '#c79a68', walnut: '#7d573b', marble: '#efede9',
  brick: '#b5654b', terrazzo: '#ddd7cb', metal: '#9aa1a8', glass: '#bcd9ee', trim: '#d9d5cd',
  fabric: '#ffffff', leaf: '#ffffff', bark: '#ffffff',
};

const thumbs = new Map<PieceKind, string>();
const listeners = new Set<() => void>();
let started = false;

export const pieceThumb = (kind: PieceKind) => thumbs.get(kind);

export function onThumbs(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Render all thumbnails in the background, a few per idle slice. */
export function renderThumbs() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const W = 240, H = 200;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return; // No spare context: the toolbar keeps its line icons.
  }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff8ee', '#4a4a52', 1.6));
  const key = new THREE.DirectionalLight('#fff4e4', 2.4);
  key.position.set(-3, 6, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#cfe0ff', 0.9);
  rim.position.set(4, 2, -5);
  scene.add(rim);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const mats = new Map<string, THREE.Material>();
  const matFor = (m: PartMat, tint: string) => {
    const k = m + tint;
    let x = mats.get(k);
    if (!x) {
      const c = new THREE.Color(COLORS[m]);
      if (tint.toLowerCase() !== '#ffffff') c.multiply(new THREE.Color(tint));
      if (m === 'leaf' || m === 'bark' || m === 'fabric') c.set(tint);
      x = m === 'glass'
        ? new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0 })
        : new THREE.MeshStandardMaterial({ color: c, roughness: m === 'metal' ? 0.4 : 0.75, metalness: m === 'metal' ? 0.6 : 0 });
      mats.set(k, x);
    }
    return x;
  };

  const queue = [...PIECE_ORDER];
  const m4 = new THREE.Matrix4();
  const box = new THREE.Box3();
  const dir = new THREE.Vector3(1.1, 0.85, 1.35).normalize();

  const one = (kind: PieceKind) => {
    const def = PIECES[kind];
    const group = new THREE.Group();
    const parts = partsFor({ id: 't', kind, x: 0, y: 1, z: 0, rot: 0, mat: def.defaultMat, color: def.defaultColor });
    for (const p of parts) {
      const mesh = new THREE.Mesh(unitGeometry(p.shape), matFor(p.mat, p.color));
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(partMatrix(p, m4));
      group.add(mesh);
    }
    scene.add(group);
    group.updateMatrixWorld(true);
    box.setFromObject(group);
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.length() / 2, 0.4);
    camera.position.copy(centre).addScaledVector(dir, 20);
    camera.lookAt(centre);
    // Fit the bounding sphere, leaving a little margin.
    const half = r * 1.04;
    camera.left = (-half * W) / H; camera.right = (half * W) / H;
    camera.top = half; camera.bottom = -half;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    thumbs.set(kind, renderer.domElement.toDataURL('image/png'));
    scene.remove(group);
  };

  const step = (deadline?: IdleDeadline) => {
    const until = performance.now() + 12;
    // Always make progress: a busy page can hand us idle slices with no time left.
    do one(queue.shift()!);
    while (queue.length && (deadline ? deadline.timeRemaining() > 2 : performance.now() < until));
    listeners.forEach((f) => f());
    if (queue.length) schedule();
    else {
      mats.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
  const schedule = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(step, { timeout: 400 });
    else setTimeout(() => step(), 16);
  };
  schedule();
}
