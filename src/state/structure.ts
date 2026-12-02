import { create } from 'zustand';
import type { Part } from '../core/catalog';
import { PartIndex, buildParts } from '../core/structure';
import type { Piece } from '../core/types';
import { useGallery } from './gallery';

/** Parts derived from the pieces, rebuilt whenever the pieces change. */
interface StructureState {
  parts: Part[];
  index: PartIndex;
  byId: Map<string, Piece>;
}

function derive(pieces: Piece[]): StructureState {
  const parts = buildParts(pieces);
  return { parts, index: new PartIndex(parts), byId: new Map(pieces.map((p) => [p.id, p])) };
}

export const useStructure = create<StructureState>(() => derive(useGallery.getState().doc.pieces));

let lastPieces = useGallery.getState().doc.pieces;
useGallery.subscribe((s) => {
  if (s.doc.pieces === lastPieces) return;
  lastPieces = s.doc.pieces;
  useStructure.setState(derive(s.doc.pieces));
});
