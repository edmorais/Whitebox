import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { bindCanvas } from '../controls/input';
import { PlayerController } from '../controls/Player';
import { setMaxAnisotropy } from '../render/artTextures';
import { useGallery } from '../state/gallery';
import { useUI } from '../state/ui';
import { BuildController } from './Build';
import { Environment } from './Environment';
import { Fixtures, LightPool } from './Fixtures';
import { Paintings } from './Paintings';
import { raycastScene } from './picking';
import { Structure } from './Structure';

/** Walk mode: show a museum label for the painting in front of you, and lock the pointer on click. */
function WalkHelpers() {
  const { camera, gl } = useThree();
  const n = useRef(0);
  useEffect(() => {
    const el = gl.domElement;
    const click = (e: PointerEvent) => {
      const ui = useUI.getState();
      if (ui.mode === 'walk' && e.pointerType === 'mouse' && !document.pointerLockElement) {
        try {
          const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
          p?.catch?.(() => undefined);
        } catch {
          /* pointer lock refused: right-drag still looks around */
        }
      }
    };
    el.addEventListener('pointerdown', click);
    return () => el.removeEventListener('pointerdown', click);
  }, [gl]);
  useFrame(() => {
    if (++n.current % 8) return;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const hits = raycastScene([camera.position.x, camera.position.y, camera.position.z], [dir.x, dir.y, dir.z], -1, 6);
    let text: string | null = null;
    if (hits.painting && (!hits.part || hits.painting.dist <= hits.part.dist + 0.1)) {
      const p = useGallery.getState().doc.paintings.find((x) => x.id === hits.painting!.paintingId);
      if (p) text = JSON.stringify({ title: p.title, artist: p.artist ?? '', date: p.date ?? '', license: p.license ?? '', w: p.realW, h: p.realH });
    }
    if (useUI.getState().plaque !== text) useUI.getState().set({ plaque: text });
  });
  return null;
}

function Effects() {
  const quality = useUI((s) => s.quality);
  if (quality === 'low') return null;
  if (quality === 'medium') {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom mipmapBlur luminanceThreshold={1.05} intensity={0.55} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <SMAA />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.9} distanceFalloff={0.6} intensity={2.2} halfRes quality="medium" />
      <Bloom mipmapBlur luminanceThreshold={1.05} intensity={0.55} radius={0.6} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <SMAA />
    </EffectComposer>
  );
}

function RendererSetup() {
  const { gl, scene, camera, get } = useThree();
  const quality = useUI((s) => s.quality);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __wb: unknown }).__wb = { gl, scene, camera, THREE, get };
    bindCanvas(gl.domElement);
    setMaxAnisotropy(Math.min(8, gl.capabilities.getMaxAnisotropy()));
  }, [gl]);
  useEffect(() => {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = quality === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    gl.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1));
  }, [gl, quality]);
  return null;
}

export function Scene() {
  const mode = useUI((s) => s.mode);
  const viewOnly = useUI((s) => s.viewOnly);
  return (
    <>
      <RendererSetup />
      <Environment />
      <Structure />
      <Paintings />
      <Fixtures />
      <LightPool />
      <PlayerController />
      {mode === 'build' && !viewOnly ? <BuildController /> : <WalkHelpers />}
      <Effects />
    </>
  );
}
