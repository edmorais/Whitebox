import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Input } from '../controls/input';
import { glideTo, player } from '../controls/Player';
import { useGallery } from '../state/gallery';
import { useUI } from '../state/ui';
import { tourRoute, viewpoint } from './tour';
import type { GalleryDoc } from '../core/types';

/** How long the tour lingers at each work when it plays by itself. */
export const TOUR_DWELL = 11;

/** Moves the visitor from work to work while a tour is on. */
export function TourController() {
  const tour = useUI((s) => s.tour);
  const doc = useGallery((s) => s.doc);
  const route = useMemo(() => tourRoute(doc), [doc]);
  const st = useRef({ arrivedAt: 0, last: -1 });

  // Glide to the current stop whenever it changes.
  useEffect(() => {
    if (!tour) { st.current.last = -1; return; }
    const p = route[tour.i];
    if (!p) { useUI.getState().set({ tour: null }); return; }
    if (st.current.last === tour.i) return;
    st.current.last = tour.i;
    // Remember the stop, so leaving and starting again picks up here.
    const ui = useUI.getState(), slot = useGallery.getState().slotId;
    if (ui.tourStops[slot] !== p.id) ui.set({ tourStops: { ...ui.tourStops, [slot]: p.id } });
    const v = viewpoint(p);
    glideTo(v.pos, v.yaw, v.pitch, 1.8);
    st.current.arrivedAt = performance.now() / 1000 + 1.8;
  }, [tour, route]);

  useFrame(() => {
    const ui = useUI.getState();
    const t = ui.tour;
    if (!t) return;
    // Walking off ends the tour where you stand.
    if (!player.glide && (Math.abs(Input.move.x) > 0.2 || Math.abs(Input.move.y) > 0.2)) { ui.set({ tour: null }); return; }
    const now = performance.now() / 1000;
    if (t.playing && !player.glide && now - st.current.arrivedAt > TOUR_DWELL) {
      st.current.arrivedAt = now + 10;
      if (t.i + 1 < route.length) ui.set({ tour: { ...t, i: t.i + 1 } });
      else ui.set({ tour: { ...t, playing: false } });
    }
  });
  return null;
}

/**
 * Where a new tour starts: the stop the visitor left it at, or the beginning
 * if there is none or the last tour got to the end.
 */
export function resumeStop(doc: GalleryDoc, slot: string, stops: Record<string, string>) {
  const route = tourRoute(doc);
  const i = route.findIndex((p) => p.id === stops[slot]);
  return i > 0 && i < route.length - 1 ? i : 0;
}

/** Tour controls shared by the keyboard and the on-screen panel. */
export const tourControls = {
  start() {
    const ui = useUI.getState();
    if (!useGallery.getState().doc.paintings.some((p) => p.tour !== 0)) { ui.toast('This gallery has no works to tour yet.'); return; }
    const g = useGallery.getState();
    const i = resumeStop(g.doc, g.slotId, ui.tourStops);
    if (ui.mode !== 'walk') ui.setMode('walk');
    useUI.getState().set({ tour: { i, playing: true }, panel: 'none', photo: false });
  },
  stop() { useUI.getState().set({ tour: null }); },
  step(delta: number) {
    const ui = useUI.getState();
    if (!ui.tour) return;
    const n = tourRoute(useGallery.getState().doc).length;
    const i = Math.max(0, Math.min(n - 1, ui.tour.i + delta));
    if (i !== ui.tour.i) ui.set({ tour: { ...ui.tour, i } });
  },
  togglePlay() {
    const ui = useUI.getState();
    if (ui.tour) ui.set({ tour: { ...ui.tour, playing: !ui.tour.playing } });
  },
};
