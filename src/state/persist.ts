import { newId } from '../core/grid';
import { starterGallery } from '../core/starter';
import { lastSlotId, listSlots, loadSlot, saveSlot } from '../core/storage';
import type { GalleryDoc } from '../core/types';
import { glideTo, teleport } from '../controls/Player';
import { useGallery } from './gallery';
import { useUI } from './ui';

/** Put the camera where a gallery wants visitors to start. */
export function placeCamera(doc: GalleryDoc) {
  const walk = useUI.getState().mode === 'walk';
  if (walk && doc.spawn) teleport(doc.spawn.pos, doc.spawn.yaw, doc.spawn.pitch, true);
  else {
    // Build view: once the app is running, fly over to the new gallery rather than cutting.
    const move = performance.now() > 2500 ? glideTo : teleport;
    if (doc.spawn) {
      // Step back from the visitor start and rise, to see the whole building.
      const { pos, yaw } = doc.spawn;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      move([pos[0] - fx * 16, pos[1] + 13, pos[2] - fz * 16], yaw, -0.42);
    } else move([0, 12, 34], 0, -0.35);
  }
}

export function openDoc(doc: GalleryDoc, slotId = newId('g')) {
  useGallery.getState().load(doc, slotId);
  useUI.getState().set({ selection: null, hover: null });
  placeCamera(doc);
}

let saveTimer = 0;
let savedRevision = -1;
export let saveState: 'saved' | 'saving' | 'error' = 'saved';
const saveListeners = new Set<() => void>();
export const onSaveState = (f: () => void) => { saveListeners.add(f); return () => { saveListeners.delete(f); }; };
const setSaveState = (s: typeof saveState) => { saveState = s; saveListeners.forEach((f) => f()); };

export async function saveNow() {
  clearTimeout(saveTimer);
  const { doc, slotId, revision } = useGallery.getState();
  if (revision === savedRevision) return;
  setSaveState('saving');
  const ok = await saveSlot(slotId, doc);
  if (ok) savedRevision = revision;
  setSaveState(ok ? 'saved' : 'error');
}

/** Load the last gallery (or the starter one) and autosave from then on. */
export async function startPersistence() {
  const last = await lastSlotId();
  const doc = last ? await loadSlot(last) : null;
  let fresh = false;
  if (doc && last) openDoc(doc, last);
  else {
    const slots = await listSlots();
    const d = slots.length ? await loadSlot(slots[0].id) : null;
    if (d) openDoc(d, slots[0].id);
    else {
      openDoc(starterGallery());
      fresh = true;
    }
  }
  savedRevision = fresh ? -1 : useGallery.getState().revision;
  if (fresh) void saveNow();
  useGallery.subscribe((s, prev) => {
    if (s.revision === prev.revision) return;
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 1200);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void saveNow(); });
  addEventListener('pagehide', () => void saveNow());
}
