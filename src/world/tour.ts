import { FACE_VEC } from '../core/grid';
import type { GalleryDoc, Painting, Vec3 } from '../core/types';
import { EYE, groundAt } from '../controls/Player';
import { raycastScene } from './picking';

/**
 * The guided tour's route: works the curator numbered come first, in their
 * order; the rest follow the hanging, floor by floor, always to the nearest
 * work not yet seen. Works numbered 0 are left out.
 */
export function tourRoute(doc: GalleryDoc): Painting[] {
  const included = doc.paintings.filter((p) => p.tour !== 0);
  const numbered = included.filter((p) => (p.tour ?? 0) > 0).sort((a, b) => a.tour! - b.tour!);
  const rest = included.filter((p) => !p.tour);
  const route = [...numbered];
  let here: Vec3 = route.length ? route[route.length - 1].pos : doc.spawn?.pos ?? [0, 1.6, -20];
  while (rest.length) {
    let best = 0, bestD = Infinity;
    rest.forEach((p, i) => {
      // Changing floors costs extra, so a floor is finished before moving on.
      const d = Math.hypot(p.pos[0] - here[0], p.pos[2] - here[2]) + Math.abs(p.pos[1] - here[1]) * 8;
      if (d < bestD) { bestD = d; best = i; }
    });
    const [p] = rest.splice(best, 1);
    route.push(p);
    here = p.pos;
  }
  return route;
}

/** Where to stand to see a work whole: in front of it, at eye height on its floor. */
export function viewpoint(p: Painting): { pos: Vec3; yaw: number; pitch: number } {
  const n = FACE_VEC[p.face];
  let d = Math.min(9, Math.max(1.8, Math.max(p.w, p.h) * 1.15 + 1));
  // Step back less if something (a wall, a column) is in the way.
  const from: Vec3 = [p.pos[0] + n[0] * 0.15, p.pos[1], p.pos[2] + n[2] * 0.15];
  const hit = raycastScene(from, [n[0], 0, n[2]], -1, d + 0.6).part;
  if (hit && hit.dist < d + 0.6) d = Math.max(1.1, hit.dist - 0.6);
  const x = p.pos[0] + n[0] * d, z = p.pos[2] + n[2] * d;
  const feet = groundAt(x, z, p.pos[1] - 0.6);
  const eye = feet + EYE;
  return { pos: [x, eye, z], yaw: Math.atan2(n[0], n[2]), pitch: Math.atan2(p.pos[1] - eye, d) * 0.9 };
}
