import { useFrame, useThree } from '@react-three/fiber';
import { TourController } from './TourController';
import { AudioDriver } from '../audio/AudioDriver';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { EffectPass, ToneMappingMode } from 'postprocessing';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Input, bindCanvas } from '../controls/input';
import { PlayerController } from '../controls/Player';
import { setMaxAnisotropy } from '../render/artTextures';
import { useGallery } from '../state/gallery';
import { useUI, type Quality } from '../state/ui';
import { useLook } from '../state/look';
import { ArtMaskPass, LookEffect, PhotoDofEffect, lookMaterialUniforms } from '../render/looks';
import { captureHooks } from '../render/capture';
import { PhotoController } from './PhotoController';
import type { LookId } from '../core/types';
import { dayFactor, sunColor, sunDirection } from './env/sun';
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
      if (ui.mode === 'walk' && !ui.photo && e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement) {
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
      if (p) text = JSON.stringify({ title: p.title, artist: p.artist ?? '', date: p.date ?? '', license: p.license ?? '', w: p.realW, h: p.realH, note: p.note ?? '' });
    }
    if (useUI.getState().plaque !== text) useUI.getState().set({ plaque: text });
  });
  return null;
}

/** Per-frame inputs of the look shader: sun, grade, focus and kernel scale. */
function useLookUniforms(effect: LookEffect, pass: EffectPass, look: LookId, quality: Quality) {
  const { camera, gl } = useThree();
  const st = useMemo(() => ({ focus: 8, n: 0, size: new THREE.Vector2(), fwd: new THREE.Vector3(), p: new THREE.Vector3() }), []);
  useFrame(() => {
    const ui = useUI.getState();
    const time = useGallery.getState().doc.time;
    const sun = sunDirection(time);
    const day = dayFactor(sun);
    // Rebuild the pass directly rather than through the effect's change event,
    // which a disposed-and-reused pass (React's strict mode) no longer hears.
    if (effect.setLook(look)) pass.recompile();
    effect.u<number>('uLite').value = quality === 'low' ? 1 : 0;
    effect.u<number>('uDay').value = day;
    gl.getDrawingBufferSize(st.size);
    effect.u<number>('uScale').value = THREE.MathUtils.clamp(st.size.y / 900, 0.6, 2.5);
    effect.u<number>('uVignette').value = { realistic: quality === 'high' ? 0.35 : 0, cinematic: 0.55, painterly: 0.3, model: 0, ink: 0, woodblock: 0 }[look];
    lookMaterialUniforms.uFlatten.value = look === 'model' ? 1 : look === 'ink' ? 0.85 : look === 'woodblock' ? 0.75 : 0;
    if (look !== 'cinematic') return;

    // The sun's place on screen, for light shafts. Fades out as it leaves the frame or sets.
    camera.getWorldDirection(st.fwd);
    const p = st.p.copy(camera.position).addScaledVector(sun, 1000).project(camera);
    const off = Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.y)) - 1);
    const strength = (st.fwd.dot(sun) > 0 ? 1 : 0) * smooth(-0.02, 0.08, sun.y) * (1 - smooth(0, 0.8, off)) * day;
    effect.u<THREE.Vector3>('uSun').value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, strength);
    effect.u<THREE.Color>('uSunColor').value.copy(sunColor(sun));

    // Grade: neutral at noon, teal and amber near sunrise and sunset, blue at night.
    const golden = smooth(-0.08, 0.04, sun.y) * (1 - smooth(0.12, 0.38, sun.y));
    const night = 1 - day;
    const mix3 = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
    const sh = mix3(mix3([0.94, 1.0, 1.07], [0.88, 0.98, 1.12], golden), [0.86, 0.94, 1.14], night);
    const hi = mix3(mix3([1.06, 1.01, 0.93], [1.12, 0.97, 0.8], golden), [1.08, 0.98, 0.88], night);
    effect.u<THREE.Vector3>('uShadowTint').value.set(sh[0], sh[1], sh[2]);
    effect.u<THREE.Vector3>('uHighTint').value.set(hi[0], hi[1], hi[2]);
    effect.u<number>('uSat').value = 1.06 + 0.08 * golden - 0.12 * night;
    effect.u<number>('uContrast').value = 1.1 + 0.04 * golden;

    // Walking: focus on what is straight ahead, and soften what lies well beyond it.
    const walking = ui.mode === 'walk' && quality !== 'low' && !ui.photo;
    if (walking && ++st.n % 6 === 0) {
      const hits = raycastScene([camera.position.x, camera.position.y, camera.position.z], [st.fwd.x, st.fwd.y, st.fwd.z], -1, 80);
      const d = Math.min(hits.part?.dist ?? 80, hits.painting?.dist ?? 80);
      st.focus += (d - st.focus) * 0.5;
    }
    effect.u<number>('uFocus').value = st.focus;
    const dof = effect.u<number>('uDof');
    dof.value += ((walking ? 1 : 0) - dof.value) * 0.1;
  });
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The post-processing chain. The painting mask is taken straight after the
 * scene render; the look runs after tone mapping, in its own pass, so it reads
 * the finished image.
 */
function EffectStack({ quality, look }: { quality: Quality; look: LookId }) {
  const { camera } = useThree();
  const mask = useMemo(() => new ArtMaskPass(), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the look after this is set per frame
  const effect = useMemo(() => new LookEffect(mask.target.texture, look), [mask]);
  const lookPass = useMemo(() => new EffectPass(camera, effect), [camera, effect]);
  const dof = useMemo(() => new PhotoDofEffect(), []);
  const dofPass = useMemo(() => { const p = new EffectPass(camera, dof); p.enabled = false; return p; }, [camera, dof]);
  useEffect(() => () => { mask.dispose(); lookPass.dispose(); dofPass.dispose(); }, [mask, lookPass, dofPass]);
  useLookUniforms(effect, lookPass, look, quality);
  // Photo mode: depth of field once the player has chosen a focus.
  useFrame(() => {
    const ui = useUI.getState();
    dofPass.enabled = ui.photo && ui.photoFocus !== null && ui.photoAperture > 0.01;
    // Only the last pass draws to the screen, and a disabled pass draws nothing.
    // Without SMAA (low quality), the depth-of-field pass is last but usually
    // off, so the look pass must draw to the screen itself; otherwise the
    // picture freezes on the last frame drawn without the chain.
    const low = quality === 'low';
    const lookOut = low && !dofPass.enabled;
    if (lookPass.renderToScreen !== lookOut) lookPass.renderToScreen = lookOut;
    if (dofPass.renderToScreen !== low) dofPass.renderToScreen = low;
    if (!dofPass.enabled) return;
    dof.u<number>('uFocus').value = ui.photoFocus!;
    dof.u<number>('uAperture').value = ui.photoAperture * (ui.photoMm / 35);
    dof.u<number>('uMaxR').value = 14 * effect.u<number>('uScale').value;
  });
  // A capture renders at a higher resolution: brushes, lines and blur scale with it.
  useEffect(() => {
    let saved: { scale: number; r: number } | null = null;
    captureHooks.setScale = (k) => {
      if (k === 1) {
        if (saved) { effect.u<number>('uScale').value = saved.scale; dof.u<number>('uMaxR').value = saved.r; saved = null; }
        return;
      }
      saved = { scale: effect.u<number>('uScale').value, r: dof.u<number>('uMaxR').value };
      effect.u<number>('uScale').value = saved.scale * k;
      dof.u<number>('uMaxR').value = saved.r * k;
    };
    return () => { captureHooks.setScale = null; };
  }, [effect, dof]);
  const model = look === 'model';
  return (
    <>
      <primitive object={mask} />
      {quality === 'high' ? <N8AO aoRadius={model ? 1.3 : 0.9} distanceFalloff={0.6} intensity={model ? 3.6 : 2.2} halfRes quality="medium" /> : null}
      {quality !== 'low' ? <Bloom mipmapBlur luminanceThreshold={1.9} luminanceSmoothing={0.3} intensity={look === 'cinematic' ? 0.85 : 0.6} radius={0.55} /> : null}
      <ToneMapping mode={ToneMappingMode.AGX} />
      <primitive object={lookPass} />
      <primitive object={dofPass} />
      {quality !== 'low' ? <SMAA /> : null}
    </>
  );
}

/**
 * Whether the post-processing chain is on. The fastest setting draws straight
 * to the screen until a look (or photo mode) needs the chain, and then keeps it.
 * Switching between the two changes the shader of every material in the scene
 * (rendering into a texture instead of the screen), which takes phones seconds;
 * doing it once, behind the "Preparing" card, keeps later look changes quick.
 */
function useChain() {
  const quality = useUI((s) => s.quality);
  const look = useLook();
  const photo = useUI((s) => s.photo);
  const kept = useRef(false);
  if (quality !== 'low' || look !== 'realistic' || photo) kept.current = true;
  return kept.current;
}

function Effects() {
  const quality = useUI((s) => s.quality);
  const look = useLook();
  return (
    <EffectComposer
      multisampling={0}
      enableNormalPass={false}
      ref={(c) => { captureHooks.composer = (c as unknown as typeof captureHooks.composer) ?? null; }}
    >
      <EffectStack quality={quality} look={look} />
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
function ShaderWarmup({ chain }: { chain: boolean }) {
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
        // With the chain on, the scene is drawn into the composer's buffer, not
        // the screen, and materials compile differently for it (no tone mapping,
        // linear colour). Compile the variant that will actually be used.
        const target = chain ? captureHooks.composer?.inputBuffer ?? null : null;
        const prev = gl.getRenderTarget();
        gl.setRenderTarget(target);
        const done = gl.compileAsync(scene, camera);
        gl.setRenderTarget(prev);
        await done;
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
  }, [gl, scene, camera, quality, env, chain]);
  return null;
}

export function Scene() {
  const chain = useChain();
  const mode = useUI((s) => s.mode);
  const viewOnly = useUI((s) => s.viewOnly);
  const photo = useUI((s) => s.photo);
  return (
    <>
      <RendererSetup />
      <Environment />
      <Structure />
      <Paintings />
      <Fixtures />
      <LightPool />
      <PlayerController />
      <AudioDriver />
      {mode === 'build' && !viewOnly && !photo ? <BuildController /> : <WalkHelpers />}
      <PhotoController />
      <TourController />
      {chain && <Effects />}
      <ShaderWarmup chain={chain} />
    </>
  );
}
