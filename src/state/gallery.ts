import { create } from 'zustand';
import { emptyDoc } from '../core/serialize';
import { newId } from '../core/grid';
import type { EnvId, Fixture, GalleryDoc, ItemRef, LookId, Painting, Piece } from '../core/types';

type Snap = Pick<GalleryDoc, 'pieces' | 'paintings' | 'fixtures'>;

interface GalleryState {
  doc: GalleryDoc;
  slotId: string;
  /** Increases on every change that should be saved. */
  revision: number;
  past: Snap[];
  future: Snap[];
  lastKey: string | null;
  lastAt: number;

  addPieces(list: Piece[]): void;
  addPainting(p: Painting): void;
  addFixture(f: Fixture): void;
  remove(refs: ItemRef[]): void;
  updatePieces(ids: string[], patch: Partial<Piece>, key?: string): void;
  updatePainting(id: string, patch: Partial<Painting>, key?: string): void;
  updateFixture(id: string, patch: Partial<Fixture>, key?: string): void;
  setEnvironment(env: EnvId): void;
  setLook(look: LookId): void;
  /** `persist: false` for continuous changes (the running clock) that should not trigger a save each frame. */
  setTime(t: number, persist?: boolean): void;
  setName(name: string): void;
  setSpawn(spawn: GalleryDoc['spawn']): void;
  undo(): void;
  redo(): void;
  load(doc: GalleryDoc, slotId: string): void;
}

const HISTORY = 150;
const snapOf = (d: GalleryDoc): Snap => ({ pieces: d.pieces, paintings: d.paintings, fixtures: d.fixtures });

export const useGallery = create<GalleryState>((set, get) => {
  /** Apply a change to the items and record undo history. Changes with the same key within a second merge into one step. */
  const commit = (next: Partial<Snap>, key?: string) => {
    const s = get();
    const now = performance.now();
    const merge = key && s.lastKey === key && now - s.lastAt < 1000;
    const past = merge ? s.past : [...s.past, snapOf(s.doc)].slice(-HISTORY);
    set({
      doc: { ...s.doc, ...next },
      past,
      future: [],
      revision: s.revision + 1,
      lastKey: key ?? null,
      lastAt: now,
    });
  };

  return {
    doc: emptyDoc(),
    slotId: newId('g'),
    revision: 0,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,

    addPieces(list) {
      if (!list.length) return;
      const withIds = list.map((p) => ({ ...p, id: p.id || newId('p') }));
      commit({ pieces: [...get().doc.pieces, ...withIds] });
    },
    addPainting(p) {
      commit({ paintings: [...get().doc.paintings, { ...p, id: p.id || newId('a') }] });
    },
    addFixture(f) {
      commit({ fixtures: [...get().doc.fixtures, { ...f, id: f.id || newId('l') }] });
    },
    remove(refs) {
      if (!refs.length) return;
      const ids = new Set(refs.map((r) => r.id));
      const d = get().doc;
      commit({
        pieces: d.pieces.filter((p) => !ids.has(p.id)),
        paintings: d.paintings.filter((p) => !ids.has(p.id)),
        fixtures: d.fixtures.filter((f) => !ids.has(f.id)),
      });
    },
    updatePieces(ids, patch, key) {
      const set_ = new Set(ids);
      commit({ pieces: get().doc.pieces.map((p) => (set_.has(p.id) ? { ...p, ...patch } : p)) }, key);
    },
    updatePainting(id, patch, key) {
      commit({ paintings: get().doc.paintings.map((p) => (p.id === id ? { ...p, ...patch } : p)) }, key);
    },
    updateFixture(id, patch, key) {
      commit({ fixtures: get().doc.fixtures.map((f) => (f.id === id ? { ...f, ...patch } : f)) }, key);
    },
    setEnvironment(environment) {
      set((s) => ({ doc: { ...s.doc, environment }, revision: s.revision + 1 }));
    },
    setLook(look) {
      set((s) => ({ doc: { ...s.doc, look }, revision: s.revision + 1 }));
    },
    setTime(time, persist = true) {
      set((s) => ({ doc: { ...s.doc, time }, revision: persist ? s.revision + 1 : s.revision }));
    },
    setName(name) {
      set((s) => ({ doc: { ...s.doc, name }, revision: s.revision + 1 }));
    },
    setSpawn(spawn) {
      set((s) => ({ doc: { ...s.doc, spawn }, revision: s.revision + 1 }));
    },
    undo() {
      const s = get();
      const prev = s.past[s.past.length - 1];
      if (!prev) return;
      set({
        doc: { ...s.doc, ...prev },
        past: s.past.slice(0, -1),
        future: [snapOf(s.doc), ...s.future].slice(0, HISTORY),
        revision: s.revision + 1,
        lastKey: null,
      });
    },
    redo() {
      const s = get();
      const next = s.future[0];
      if (!next) return;
      set({
        doc: { ...s.doc, ...next },
        past: [...s.past, snapOf(s.doc)],
        future: s.future.slice(1),
        revision: s.revision + 1,
        lastKey: null,
      });
    },
    load(doc, slotId) {
      set({ doc, slotId, past: [], future: [], revision: get().revision + 1, lastKey: null });
    },
  };
});
