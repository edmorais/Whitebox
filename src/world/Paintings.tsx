import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { faceYaw } from '../core/grid';
import { FRAME_WIDTH } from '../core/placement';
import type { FrameStyle, Painting } from '../core/types';
import { useArtTexture } from '../render/artTextures';
import { markArtMaterial } from '../render/looks';
import { partMaterial } from '../render/materials';
import { useGallery } from '../state/gallery';

const box = new THREE.BoxGeometry(1, 1, 1);
const plane = new THREE.PlaneGeometry(1, 1);

const frameMats: Record<Exclude<FrameStyle, 'none'>, () => THREE.Material> = {
  black: () => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.42, metalness: 0.1 }),
  white: () => new THREE.MeshStandardMaterial({ color: '#efede6', roughness: 0.6 }),
  gilded: () => new THREE.MeshStandardMaterial({ color: '#d6a84c', roughness: 0.3, metalness: 1 }),
  oak: () => partMaterial('oak'),
  walnut: () => partMaterial('walnut'),
};
const matCache = new Map<string, THREE.Material>();
function frameMat(style: Exclude<FrameStyle, 'none'>) {
  let m = matCache.get(style);
  if (!m) matCache.set(style, (m = frameMats[style]()));
  return m;
}
const innerGold = new THREE.MeshStandardMaterial({ color: '#a77b2d', roughness: 0.38, metalness: 1 });
const backing = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.9 });
const loadingMat = new THREE.MeshStandardMaterial({ color: '#cfcac0', roughness: 0.9 });

const DEPTH: Record<FrameStyle, number> = { none: 0.02, black: 0.035, white: 0.035, gilded: 0.065, oak: 0.045, walnut: 0.045 };

function FrameBars({ w, h, fw, depth, mat, z = 0 }: { w: number; h: number; fw: number; depth: number; mat: THREE.Material; z?: number }) {
  const W = w + fw * 2;
  return (
    <group position={[0, 0, z + depth / 2]}>
      <mesh geometry={box} material={mat} position={[0, h / 2 + fw / 2, 0]} scale={[W, fw, depth]} castShadow receiveShadow />
      <mesh geometry={box} material={mat} position={[0, -h / 2 - fw / 2, 0]} scale={[W, fw, depth]} castShadow receiveShadow />
      <mesh geometry={box} material={mat} position={[-w / 2 - fw / 2, 0, 0]} scale={[fw, h, depth]} castShadow receiveShadow />
      <mesh geometry={box} material={mat} position={[w / 2 + fw / 2, 0, 0]} scale={[fw, h, depth]} castShadow receiveShadow />
    </group>
  );
}

/** One hung artwork: frame, backing and the image itself. */
export const PaintingMesh = memo(function PaintingMesh({ p }: { p: Painting }) {
  const { camera } = useThree();
  const [near, setNear] = useState(false);
  const frameCount = useRef(Math.floor(Math.random() * 20));
  const thumb = useArtTexture(p.thumb);
  const full = useArtTexture(near && p.full !== p.thumb ? p.full : null);
  const tex = full ?? thumb;
  const mat = useMemo(() => (tex ? markArtMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 })) : null), [tex]);
  useEffect(() => () => mat?.dispose(), [mat]);
  const pos = useMemo(() => new THREE.Vector3(...p.pos), [p.pos]);

  // Load the large image only when the camera is close.
  useFrame(() => {
    if (++frameCount.current % 20) return;
    const d = camera.position.distanceTo(pos);
    const needed = Math.max(p.w, p.h) * 2.2 + 5;
    if (!near && d < needed) setNear(true);
    else if (near && d > needed + 6) setNear(false);
  });

  const fw = FRAME_WIDTH[p.frame];
  const depth = DEPTH[p.frame];
  return (
    <group position={p.pos} rotation={[0, faceYaw(p.face), 0]}>
      <mesh geometry={box} material={backing} position={[0, 0, depth * 0.4]} scale={[p.w, p.h, depth * 0.8]} castShadow receiveShadow />
      <mesh geometry={plane} material={mat ?? loadingMat} position={[0, 0, depth * 0.8 + 0.001]} scale={[p.w, p.h, 1]} receiveShadow />
      {p.frame !== 'none' && <FrameBars w={p.w} h={p.h} fw={fw} depth={depth} mat={frameMat(p.frame)} />}
      {p.frame === 'gilded' && <FrameBars w={p.w - 0.004} h={p.h - 0.004} fw={0.018} depth={depth + 0.002} z={0.01} mat={innerGold} />}
    </group>
  );
});

export function Paintings() {
  const paintings = useGallery((s) => s.doc.paintings);
  return (
    <group>
      {paintings.map((p) => (
        <PaintingMesh key={p.id} p={p} />
      ))}
    </group>
  );
}
