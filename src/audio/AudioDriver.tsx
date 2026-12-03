import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { EYE, bob, isIndoors, player, surfaceAt } from '../controls/Player';
import { useGallery } from '../state/gallery';
import { useUI } from '../state/ui';
import { dayFactor, sunDirection } from '../world/env/sun';
import { Ambience, Murmur } from './ambience';
import { setIndoor, setListener, setVolume } from './engine';
import { step, surfaceOf, uiClick, type Surface } from './sfx';
import type { EnvId } from '../core/types';

/** The open ground underfoot in each setting. */
const GROUND: Record<EnvId, Surface> = {
  meadow: 'grass', coast: 'grass', desert: 'sand', alpine: 'snow', smallCity: 'pavement', bigCity: 'pavement',
};

/** Clicks for buttons and tiles anywhere in the interface. */
const CLICKABLE = '.btn, .tool, .tabs button, .seg button, .menu button, .env-opt, .look-opt, .preset, .dialog-tabs button, .brand, .scene-btn, .pill, .mat, .swatch, .art';

/** Keeps the sound in step with the world: listener, ambience, room, footsteps. */
export function AudioDriver() {
  const { camera } = useThree();
  const st = useMemo(() => ({ fwd: new THREE.Vector3(), n: 0, indoor: 0, lastStep: 0, airborne: false }), []);
  const amb = useMemo(() => new Ambience(), []);
  const murmur = useMemo(() => new Murmur(), []);
  const volume = useUI((s) => s.volume);
  const muted = useUI((s) => s.muted);
  useEffect(() => setVolume(volume, muted), [volume, muted]);

  // Interface clicks, delegated so every button gets one.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(CLICKABLE);
      if (el && !(el as HTMLButtonElement).disabled) uiClick(el.matches('.tool, .btn.primary, .look-opt, .preset'));
    };
    addEventListener('pointerdown', onDown, true);
    return () => removeEventListener('pointerdown', onDown, true);
  }, []);

  const lastLanding = useRef(0);

  useFrame(() => {
    const doc = useGallery.getState().doc;
    camera.getWorldDirection(st.fwd);
    setListener(camera.position.x, camera.position.y, camera.position.z, st.fwd.x, st.fwd.y, st.fwd.z);
    amb.update(doc.environment, dayFactor(sunDirection(doc.time)));

    // Inside or out, checked a few times a second and eased.
    if (++st.n % 10 === 0) {
      const target = isIndoors(camera.position) ? 1 : 0;
      st.indoor += (target - st.indoor) * 0.35;
      setIndoor(st.indoor);
    }

    const ui = useUI.getState();
    murmur.update(ui.murmur && ui.mode === 'walk' && st.indoor > 0.5);
    // Footsteps: one at each footfall of the walking bob.
    if (ui.mode !== 'walk') { st.lastStep = Math.floor(bob.phase / Math.PI); return; }
    const feet = player.pos.y - EYE;
    const surface = (): Surface => {
      const m = surfaceAt(player.pos.x, player.pos.z, feet);
      return m ? surfaceOf(m) : GROUND[doc.environment];
    };
    const k = Math.floor(bob.phase / Math.PI);
    if (k !== st.lastStep) {
      st.lastStep = k;
      if (player.grounded && bob.amount > 0.15) step(surface(), [player.pos.x, feet + 0.05, player.pos.z]);
    }
    // A firmer step when landing from a jump or a drop.
    if (!player.grounded) st.airborne = true;
    else if (st.airborne) {
      st.airborne = false;
      const now = performance.now();
      if (now - lastLanding.current > 300) { lastLanding.current = now; step(surface(), [player.pos.x, feet, player.pos.z], true); }
    }
  });
  return null;
}
