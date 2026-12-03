import { PIECES } from './catalog';
import { MAX_X, MAX_Y, MAX_Z, MIN_X, MIN_Z, clamp, newId } from './grid';
import type {
  EnvId, Face, LookId, Fixture, FixtureKind, FrameStyle, GalleryDoc, MaterialId, Painting, Piece, PieceKind, Rot, Vec3,
} from './types';

export const ENV_IDS: EnvId[] = ['meadow', 'coast', 'desert', 'alpine', 'smallCity', 'bigCity'];
export const LOOK_IDS: LookId[] = ['realistic', 'cinematic', 'painterly', 'model', 'ink', 'woodblock'];
const FACES: Face[] = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
const MATS: MaterialId[] = ['plaster', 'concrete', 'oak', 'walnut', 'marble', 'brick', 'terrazzo', 'metal'];
const FRAMES: FrameStyle[] = ['none', 'black', 'white', 'gilded', 'oak', 'walnut'];
const FIXTURES: FixtureKind[] = ['downlight', 'panel', 'pendant', 'sconce', 'picture', 'strip'];

export function emptyDoc(name = 'Untitled gallery'): GalleryDoc {
  return { format: 'whitebox-gallery', version: 1, name, environment: 'meadow', time: 14, pieces: [], paintings: [], fixtures: [] };
}

export function docToJSON(doc: GalleryDoc): string {
  return JSON.stringify(doc, null, 1);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v.slice(0, 2000) : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const vec = (v: unknown): Vec3 | null =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (v as Vec3) : null;
const httpsUrl = (v: unknown) => {
  const s = str(v);
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? s : '';
  } catch {
    return '';
  }
};

export class ImportError extends Error {}

/**
 * Read a gallery from untrusted JSON. Unknown fields are dropped and values are
 * clamped to the build volume, so a hand-edited file cannot break the game.
 */
export function docFromJSON(text: string): { doc: GalleryDoc; skipped: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('This file is not valid JSON.');
  }
  if (!isObj(raw) || raw.format !== 'whitebox-gallery') {
    throw new ImportError('This JSON file is not a Whitebox gallery.');
  }
  if (num(raw.version, 0) > 1) {
    throw new ImportError('This gallery was saved by a newer version of Whitebox.');
  }
  let skipped = 0;
  const pieces: Piece[] = [];
  const seen = new Set<string>();
  const uid = (v: unknown) => {
    let id = str(v);
    if (!id || seen.has(id)) id = newId();
    seen.add(id);
    return id;
  };
  for (const p of Array.isArray(raw.pieces) ? raw.pieces : []) {
    if (!isObj(p) || !(String(p.kind) in PIECES)) { skipped++; continue; }
    const kind = p.kind as PieceKind;
    const def = PIECES[kind];
    pieces.push({
      id: uid(p.id),
      kind,
      x: clamp(Math.round(num(p.x, 0)), MIN_X, MAX_X),
      y: clamp(Math.round(num(p.y, 0)), 0, MAX_Y),
      z: clamp(Math.round(num(p.z, 0)), MIN_Z, MAX_Z),
      rot: (clamp(Math.round(num(p.rot, 0)), 0, 3) % (def.placement === 'edge' ? 2 : 4)) as Rot,
      mat: oneOf(p.mat, MATS, def.defaultMat),
      color: color(p.color, def.defaultColor),
    });
  }
  const paintings: Painting[] = [];
  for (const p of Array.isArray(raw.paintings) ? raw.paintings : []) {
    const pos = isObj(p) ? vec(p.pos) : null;
    const thumb = isObj(p) ? httpsUrl(p.thumb) : '';
    if (!isObj(p) || !pos || !thumb) { skipped++; continue; }
    const face = oneOf(p.face, FACES, 'pz');
    if (face === 'py' || face === 'ny') { skipped++; continue; }
    const w = clamp(num(p.w, 1), 0.05, 20);
    const h = clamp(num(p.h, 1), 0.05, 20);
    paintings.push({
      id: uid(p.id),
      qid: typeof p.qid === 'string' && /^Q\d+$/.test(p.qid) ? p.qid : undefined,
      file: str(p.file),
      title: str(p.title, 'Untitled'),
      artist: typeof p.artist === 'string' ? str(p.artist) : undefined,
      date: typeof p.date === 'string' ? str(p.date) : undefined,
      license: typeof p.license === 'string' ? str(p.license) : undefined,
      thumb,
      full: httpsUrl(p.full) || thumb,
      pageUrl: httpsUrl(p.pageUrl),
      realW: typeof p.realW === 'number' ? p.realW : null,
      realH: typeof p.realH === 'number' ? p.realH : null,
      aspect: clamp(num(p.aspect, w / h), 0.05, 20),
      pos: [clamp(pos[0], MIN_X - 1, MAX_X + 1), clamp(pos[1], 0, MAX_Y + 1), clamp(pos[2], MIN_Z - 1, MAX_Z + 1)],
      face,
      w,
      h,
      frame: oneOf(p.frame, FRAMES, 'black'),
      note: typeof p.note === 'string' && p.note.trim() ? p.note.slice(0, 600) : undefined,
      tour: typeof p.tour === 'number' && Number.isFinite(p.tour) ? Math.max(0, Math.min(999, Math.round(p.tour))) : undefined,
    });
  }
  const fixtures: Fixture[] = [];
  for (const f of Array.isArray(raw.fixtures) ? raw.fixtures : []) {
    const pos = isObj(f) ? vec(f.pos) : null;
    if (!isObj(f) || !pos || !FIXTURES.includes(f.kind as FixtureKind)) { skipped++; continue; }
    fixtures.push({
      id: uid(f.id),
      kind: f.kind as FixtureKind,
      pos: [clamp(pos[0], MIN_X - 1, MAX_X + 1), clamp(pos[1], 0, MAX_Y + 1), clamp(pos[2], MIN_Z - 1, MAX_Z + 1)],
      face: oneOf(f.face, FACES, 'ny'),
      axis: f.axis === 1 ? 1 : 0,
      kelvin: clamp(num(f.kelvin, 3000), 1800, 8000),
      intensity: clamp(num(f.intensity, 1), 0.1, 3),
      drop: typeof f.drop === 'number' ? clamp(f.drop, 0.2, 10) : undefined,
      span: typeof f.span === 'number' ? clamp(f.span, 0.2, 3) : undefined,
    });
  }
  let spawn: GalleryDoc['spawn'];
  if (isObj(raw.spawn)) {
    const pos = vec(raw.spawn.pos);
    if (pos) spawn = { pos, yaw: num(raw.spawn.yaw, 0), pitch: clamp(num(raw.spawn.pitch, 0), -1.5, 1.5) };
  }
  const doc: GalleryDoc = {
    format: 'whitebox-gallery',
    version: 1,
    name: str(raw.name, 'Imported gallery').slice(0, 80) || 'Imported gallery',
    environment: oneOf(raw.environment, ENV_IDS, 'meadow'),
    time: clamp(num(raw.time, 14), 0, 24),
    look: raw.look === undefined ? undefined : oneOf(raw.look, LOOK_IDS, 'realistic'),
    pieces,
    paintings,
    fixtures,
    spawn,
  };
  return { doc, skipped };
}

export function downloadJSON(doc: GalleryDoc) {
  const blob = new Blob([docToJSON(doc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = doc.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'gallery';
  a.href = url;
  a.download = `${safe}.whitebox.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
