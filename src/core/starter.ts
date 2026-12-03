import { FRAME_WIDTH } from './placement';
import { newId } from './grid';
import { emptyDoc } from './serialize';
import type { ArtRecord, Face, Fixture, FrameStyle, GalleryDoc, Painting, Piece, PieceKind, Rot } from './types';
import { PIECES } from './catalog';

// A small first gallery so a new player has something to walk around and edit.

// upload.wikimedia.org serves these hand-built thumbnail paths; thumb.wikimedia.org can refuse them.
const T = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';
const art = (o: Omit<ArtRecord, 'thumb' | 'full' | 'pageUrl' | 'license'> & { path: string }): ArtRecord => {
  const name = o.path.split('/').pop()!;
  return {
    qid: o.qid, file: o.file, title: o.title, artist: o.artist, date: o.date,
    license: 'Public domain',
    thumb: `${T}${o.path}/500px-${name}`,
    full: `${T}${o.path}/1280px-${name}`,
    pageUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(o.file.replace(/ /g, '_'))}`,
    realW: o.realW, realH: o.realH, aspect: o.aspect,
  };
};

const WORKS = {
  nightWatch: art({ qid: 'Q219831', file: 'La ronda de noche, por Rembrandt van Rijn.jpg', path: '3/3a/La_ronda_de_noche%2C_por_Rembrandt_van_Rijn.jpg', title: 'The Night Watch', artist: 'Rembrandt', date: '1642', realW: 4.37, realH: 3.63, aspect: 1.229 }),
  venus: art({ qid: 'Q151047', file: 'Sandro Botticelli - La nascita di Venere - Google Art Project - edited.jpg', path: '0/0b/Sandro_Botticelli_-_La_nascita_di_Venere_-_Google_Art_Project_-_edited.jpg', title: 'The Birth of Venus', artist: 'Sandro Botticelli', date: '1480s', realW: 2.785, realH: 1.725, aspect: 1.592 }),
  starry: art({ qid: 'Q45585', file: 'Van Gogh - Starry Night - Google Art Project.jpg', path: 'e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg', title: 'The Starry Night', artist: 'Vincent van Gogh', date: '1889', realW: 0.921, realH: 0.737, aspect: 1.263 }),
  kiss: art({ qid: 'Q698487', file: 'The Kiss - Gustav Klimt - Google Cultural Institute.jpg', path: '4/40/The_Kiss_-_Gustav_Klimt_-_Google_Cultural_Institute.jpg', title: 'The Kiss', artist: 'Gustav Klimt', date: '1907', realW: 1.8, realH: 1.8, aspect: 0.997 }),
  mona: art({ qid: 'Q12418', file: 'Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg', path: 'e/ec/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg', title: 'Mona Lisa', artist: 'Leonardo da Vinci', date: '1503', realW: 0.534, realH: 0.794, aspect: 0.671 }),
  pearl: art({ qid: 'Q185372', file: '1665 Girl with a Pearl Earring.jpg', path: '0/0f/1665_Girl_with_a_Pearl_Earring.jpg', title: 'Girl with a Pearl Earring', artist: 'Johannes Vermeer', date: '1665', realW: 0.39, realH: 0.445, aspect: 0.844 }),
};

export function starterGallery(): GalleryDoc {
  const doc = emptyDoc('First gallery');
  doc.time = 15.5;
  const pieces: Piece[] = [];
  const add = (kind: PieceKind, x: number, y: number, z: number, rot: Rot = 0) => {
    const d = PIECES[kind];
    pieces.push({ id: newId('p'), kind, x, y, z, rot, mat: d.defaultMat, color: d.defaultColor });
  };
  const X0 = -8, X1 = 8, Z0 = -6, Z1 = 6;
  for (let x = X0; x < X1; x += 2) for (let z = Z0; z < Z1; z += 2) {
    add('floor', x, 0, z);
    add('ceiling', x, 4, z);
  }
  for (const y of [0, 2]) {
    for (let x = X0; x < X1; x += 2) {
      add('wall', x, y, Z0, 0);
      if (y === 0) add(x === -2 || x === 0 ? 'door' : 'glass', x, 0, Z1, 0);
      else add('wall', x, y, Z1, 0);
    }
    for (let z = Z0; z < Z1; z += 2) {
      add('wall', X0, y, z, 1);
      add('wall', X1, y, z, 1);
    }
  }
  add('bench', -1, 0, -1, 0);
  add('bench', -1, 0, 1, 0);
  doc.pieces = pieces;

  const paintings: Painting[] = [];
  const hang = (a: ArtRecord, face: Face, u: number, frame: FrameStyle, cy?: number) => {
    const w = a.realW!, h = a.realH!;
    const y = cy ?? Math.max(1.5, h / 2 + FRAME_WIDTH[frame] + 0.3);
    const pos: [number, number, number] =
      face === 'pz' ? [u, y, Z0 + 0.1] : face === 'px' ? [X0 + 0.1, y, u] : [X1 - 0.1, y, u];
    paintings.push({ ...a, id: newId('a'), pos, face, w, h, frame });
  };
  hang(WORKS.nightWatch, 'pz', 0, 'black', 2.12);
  hang(WORKS.venus, 'px', -2.2, 'gilded');
  hang(WORKS.starry, 'px', 2.8, 'gilded');
  hang(WORKS.kiss, 'nx', -2.4, 'none');
  hang(WORKS.mona, 'nx', 1.2, 'walnut');
  hang(WORKS.pearl, 'nx', 3.6, 'black');
  doc.paintings = paintings;

  const fixtures: Fixture[] = [];
  const fx = (kind: Fixture['kind'], pos: [number, number, number], face: Face, extra: Partial<Fixture> = {}) =>
    fixtures.push({ id: newId('l'), kind, pos, face, axis: 0, kelvin: 3000, intensity: 1, ...extra });
  for (const x of [-7, -5, -3, -1, 1, 3, 5, 7]) fx('strip', [x, 4, Z0 + 0.15], 'ny', { axis: 0, kelvin: 3500 });
  for (const z of [-2.2, 2.8]) fx('downlight', [X0 + 1.2, 4, z], 'ny');
  for (const z of [-2.4, 1.2, 3.6]) fx('downlight', [X1 - 1.2, 4, z], 'ny');
  fx('pendant', [0, 4, 0], 'ny', { drop: 1.4, kelvin: 2700 });
  fx('panel', [-4.5, 4, 2.5], 'ny', { kelvin: 4000, intensity: 0.6 });
  fx('panel', [4.5, 4, 2.5], 'ny', { kelvin: 4000, intensity: 0.6 });
  const pearl = paintings[paintings.length - 1];
  fx('picture', [pearl.pos[0], pearl.pos[1] + pearl.h / 2 + FRAME_WIDTH.black + 0.06, pearl.pos[2]], 'nx', { span: 0.3 });
  const mona = paintings[paintings.length - 2];
  fx('picture', [mona.pos[0], mona.pos[1] + mona.h / 2 + FRAME_WIDTH.walnut + 0.06, mona.pos[2]], 'nx', { span: 0.35 });
  doc.fixtures = fixtures;
  doc.spawn = { pos: [0, 1.62, 13], yaw: 0, pitch: -0.05 };
  return doc;
}
