import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { Input, bindCanvas } from '../controls/input';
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
    Input.leftLook = true;
    const click = (e: PointerEvent) => {
      const ui = useUI.getState();
      if (ui.mode === 'walk' && e.pointerType === 'mouse' && e.button === 0 && !ui.walkHintDismissed) ui.set({ walkHintDismissed: true });
      if (ui.mode === 'walk' && e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement) {
        try {
          const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
          p?.catch?.(() => undefined);
        } catch {
          /* pointer lock refused: right-drag still looks around */
        }
      }
    };
    el.addEventListener('pointerdown', click);
    return () => {
      el.removeEventListener('pointerdown', click);
      Input.leftLook = false;
    };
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
        <Bloom mipmapBlur luminanceThreshold={1.9} luminanceSmoothing={0.3} intensity={0.6} radius={0.55} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <HueSaturation saturation={0.12} />
        <BrightnessContrast contrast={0.06} />
        <SMAA />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.9} distanceFalloff={0.6} intensity={2.2} halfRes quality="medium" />
      <Bloom mipmapBlur luminanceThreshold={1.9} luminanceSmoothing={0.3} intensity={0.6} radius={0.55} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <HueSaturation saturation={0.12} />
      <BrightnessContrast contrast={0.06} />
      <Vignette offset={0.32} darkness={0.42} />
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
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 1.5 : quality === 'medium' ? 1.25 : 1));
  }, [gl, quality]);
  return null;
}

/**
 * Compile every shader in the background before drawing, instead of letting
 * the first frame do it. On Windows, browsers compile through ANGLE/Direct3D,
 * which can take seconds; with KHR_parallel_shader_compile this happens off
 * the main thread, so the page stays responsive and shows a progress note.
 * It runs again when the environment or the quality level changes.
 */
function ShaderWarmup() {
  const { gl, scene, camera } = useThree();
  const quality = useUI((s) => s.quality);
  const env = useGallery((s) => s.doc.environment);
  useLayoutEffect(() => {
    let live = true;
    // App pauses the render loop while `preparing` is true.
    useUI.getState().set({ preparing: true });
    if (import.meta.env.DEV) console.info('[whitebox] compiling shaders…');
    // Let the browser paint the overlay first, then compile.
    const t = setTimeout(async () => {
      const t0 = performance.now();
      try {
        await gl.compileAsync(scene, camera);
      } catch {
        /* fall back to compiling on the first frame */
      }
      if (!live) return;
      if (import.meta.env.DEV) console.info(`[whitebox] shaders ready in ${Math.round(performance.now() - t0)} ms`);
      useUI.getState().set({ preparing: false });
    }, 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [gl, scene, camera, quality, env]);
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
      <ShaderWarmup />
    </>
  );
}
