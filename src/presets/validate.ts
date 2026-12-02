import { PIECES, boxesOverlap, claimBox, classesConflict } from '../core/catalog';
import { FACE_VEC, faceTangents } from '../core/grid';
import { FRAME_WIDTH, paintingOverlaps } from '../core/placement';
import { PartIndex, buildParts } from '../core/structure';
import type { GalleryDoc, Vec3 } from '../core/types';

/** Dev check for preset galleries: overlaps, art off its wall, art through a ceiling. */
export function validateDoc(doc: GalleryDoc): string[] {
  const issues: string[] = [];
  const claims = doc.pieces.map((p) => ({ p, cls: PIECES[p.kind].cls, box: claimBox(p) }));
  for (let i = 0; i < claims.length; i++) {
    for (let j = i + 1; j < claims.length; j++) {
      const a = claims[i], b = claims[j];
      if (!classesConflict(a.cls, b.cls)) continue;
      // Columns run up into the slabs they carry; that is intended.
      if ((a.p.kind === 'column' && b.cls === 'slab') || (b.p.kind === 'column' && a.cls === 'slab')) continue;
      if (boxesOverlap(a.box, b.box)) issues.push(`overlap ${a.p.kind}@${a.p.x},${a.p.y},${a.p.z} × ${b.p.kind}@${b.p.x},${b.p.y},${b.p.z}`);
    }
  }
  const index = new PartIndex(buildParts(doc.pieces));
  for (const p of doc.paintings) {
    const n = FACE_VEC[p.face];
    const [t1] = faceTangents(p.face);
    const fw = FRAME_WIDTH[p.frame];
    const hw = p.w / 2 + fw, hh = p.h / 2 + fw;
    for (const [du, dv] of [[0, 0], [-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]]) {
      const o: Vec3 = [p.pos[0] + t1[0] * du + n[0] * 0.3, p.pos[1] + dv, p.pos[2] + t1[2] * du + n[2] * 0.3];
      const h = index.raycast(o, [-n[0], -n[1], -n[2]], 0.6);
      if (!h || h.dist > 0.36) { issues.push(`off wall: ${p.title} (corner ${du.toFixed(1)},${dv.toFixed(1)})`); break; }
    }
    const top: Vec3 = [p.pos[0] + n[0] * 0.05, p.pos[1], p.pos[2] + n[2] * 0.05];
    const up = index.raycast(top, [0, 1, 0], 20);
    if (up && up.dist < hh + 0.05) issues.push(`through ceiling: ${p.title}`);
    if (paintingOverlaps(p, doc.paintings)) issues.push(`overlaps another painting: ${p.title}`);
  }
  return issues;
}
