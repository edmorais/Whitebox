import { createStore, del, get, set } from 'idb-keyval';
import { docFromJSON, docToJSON } from './serialize';
import type { GalleryDoc } from './types';

// Galleries live in IndexedDB: an index of slots plus one record per slot.
// Every call is wrapped so private windows or blocked storage just mean
// "nothing saved" instead of a crash.

export interface SlotInfo {
  id: string;
  name: string;
  updated: number;
  pieces: number;
  paintings: number;
}

let store: ReturnType<typeof createStore> | null = null;
function db() {
  if (!store) store = createStore('whitebox', 'galleries');
  return store;
}

const INDEX = 'slots';
const LAST = 'lastSlot';

export async function listSlots(): Promise<SlotInfo[]> {
  try {
    const list = (await get<SlotInfo[]>(INDEX, db())) ?? [];
    return [...list].sort((a, b) => b.updated - a.updated);
  } catch {
    return [];
  }
}

export async function saveSlot(id: string, doc: GalleryDoc): Promise<boolean> {
  try {
    await set('slot:' + id, docToJSON(doc), db());
    const list = (await get<SlotInfo[]>(INDEX, db())) ?? [];
    const info: SlotInfo = { id, name: doc.name, updated: Date.now(), pieces: doc.pieces.length, paintings: doc.paintings.length };
    const next = list.filter((s) => s.id !== id);
    next.push(info);
    await set(INDEX, next, db());
    await set(LAST, id, db());
    return true;
  } catch {
    return false;
  }
}

export async function loadSlot(id: string): Promise<GalleryDoc | null> {
  try {
    const text = await get<string>('slot:' + id, db());
    if (!text) return null;
    await set(LAST, id, db());
    return docFromJSON(text).doc;
  } catch {
    return null;
  }
}

export async function deleteSlot(id: string): Promise<void> {
  try {
    await del('slot:' + id, db());
    const list = (await get<SlotInfo[]>(INDEX, db())) ?? [];
    await set(INDEX, list.filter((s) => s.id !== id), db());
  } catch {
    /* storage unavailable */
  }
}

export async function lastSlotId(): Promise<string | null> {
  try {
    return (await get<string>(LAST, db())) ?? null;
  } catch {
    return null;
  }
}
