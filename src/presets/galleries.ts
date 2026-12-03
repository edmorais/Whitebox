import type { GalleryDoc, MaterialId, PieceKind } from '../core/types';
import { Builder, type WallFace } from './builder';

// Five preset galleries. Each is a small building that uses height: courtyards
// and loggias, mezzanines and ramps, stepped terraces, stacked pavilions and an
// atrium with a roof terrace.

type Open = Record<number, PieceKind | 'none'>;
const face = (line: 'x' | 'z', at: number, side: 1 | -1, floor: number): WallFace => ({ line, at, side, floor });
const S = (mat: MaterialId, color = '#ffffff') => ({ mat, color });

/** Walls of one storey band (2 m) for a rectangle, with openings per side. */
function band(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number, style: { mat: MaterialId; color: string }, open: Partial<Record<'n' | 's' | 'e' | 'w', Open>> = {}) {
  b.wall(x0, z0, x1, z0, y, 1, style, open.s);
  b.wall(x0, z1, x1, z1, y, 1, style, open.n);
  b.wall(x0, z0, x0, z1, y, 1, style, open.w);
  b.wall(x1, z0, x1, z1, y, 1, style, open.e);
}

// ---------------------------------------------------------------------------
// 1. Renaissance to Baroque: a palazzo around an open cortile, with a loggia.

export function renaissanceBaroque(): GalleryDoc {
  const b = new Builder('Renaissance to Baroque', 'smallCity', 16.4);
  const red = S('plaster', '#9b4c3a');
  const ochre = S('plaster', '#d9bf9f');
  const marble = S('marble');
  const X0 = -14, X1 = 14, Z0 = -12, Z1 = 12;
  const court: [number, number, number, number] = [-6, -4, 6, 4];
  const stairHole: [number, number, number, number] = [-12, -2, -8, 6];

  // Ground floor (Renaissance), terracotta walls.
  b.floor(X0, Z0, X1, Z1, 0, S('terrazzo'));
  // A single 4 x 4 m grand entrance on the south front.
  band(b, X0, Z0, X1, Z1, 0, red, { s: { [-2]: 'none', 0: 'none' } });
  band(b, X0, Z0, X1, Z1, 2, red, { s: { [-2]: 'none', 0: 'none' } });
  b.piece('door4', -2, 0, Z0, 0, red);
  // Upper floor (Baroque), ochre walls with a few windows.
  b.floor(X0, Z0, X1, Z1, 4, S('oak'), [court, stairHole]);
  band(b, X0, Z0, X1, Z1, 4, ochre, { s: { [-14]: 'window', 12: 'window' }, e: { [-12]: 'window', 10: 'window' } });
  band(b, X0, Z0, X1, Z1, 6, ochre);
  b.ceiling(X0, Z0, X1, Z1, 8, S('plaster', '#f1e9dc'), [court]);

  // Arcade and loggia: columns around the cortile on both floors.
  for (const x of [-7, -3, 2, 6]) for (const z of [-5, 4]) { b.column(x, z, 0, 2, marble); b.column(x, z, 4, 2, marble); }
  for (const x of [-7, 6]) { b.column(x, -1, 0, 2, marble); b.column(x, -1, 4, 2, marble); }
  b.railing(-6, -4, 6, -4, 4);
  b.railing(-6, 4, 6, 4, 4);
  b.railing(-6, -4, -6, 4, 4);
  b.railing(6, -4, 6, 4, 4);
  // One grand marble stair in the west wing, rising a full storey.
  b.piece('stairs4', -12, 0, -2, 0, S('marble'));
  b.railing(-12, -2, -12, 6, 4);
  b.railing(-8, -2, -8, 6, 4);
  b.railing(-12, -2, -8, -2, 4);
  // Benches in the cortile.
  b.piece('bench', -1, 0, -2, 0, S('walnut'));
  b.piece('bench', -1, 0, 1, 0, S('walnut'));

  // Renaissance, ground floor.
  b.row(['garden', 'primavera', 'sistine'], face('z', Z1, -1, 0), -13, 13, 'gilded');
  b.row(['arnolfini', 'ermine'], face('z', Z0, 1, 0), -13.4, -2.6, 'gilded');
  b.row(['durer1500', 'urbino'], face('z', Z0, 1, 0), 2.6, 13.4, 'gilded');
  b.row(['hunters', 'ambassadors'], face('x', X1, -1, 0), -11.5, 11.5, 'gilded');
  // Baroque, upstairs.
  b.row(['meninas', 'matthew'], face('z', Z1, -1, 4), -13, 13, 'gilded');
  b.row(['milkmaid', 'delft'], face('z', Z0, 1, 4), -11.8, 0, 'walnut');
  b.row(['caravjudith', 'circles', 'rubensparis'], face('x', X1, -1, 4), -11.4, 11.4, 'gilded');

  // Lights: wall washers in the wings, downlights in the corridors.
  b.wash(face('z', Z1, -1, 0), X0, X1, 3.8);
  b.wash(face('z', Z0, 1, 0), X0, X1, 3.8);
  b.wash(face('x', X1, -1, 0), -12, 12, 3.8);
  b.wash(face('z', Z1, -1, 4), X0, X1, 8);
  b.wash(face('x', X1, -1, 4), -12, 12, 8);
  b.downlights(X0, -12, X1, -6, 3.8, 6, { kelvin: 2800 });
  b.downlights(X0, 6, X1, 12, 3.8, 6, { kelvin: 2800 });
  b.fixture('downlight', [-13, 3.8, -3], 'ny', { kelvin: 2800 });
  b.fixture('downlight', [-13, 3.8, 2], 'ny', { kelvin: 2800 });
  b.downlights(X0, -12, X1, -6, 8, 6, { kelvin: 2800 });
  b.downlights(X0, 6, X1, 12, 8, 6, { kelvin: 2800 });
  b.downlights(6, -4, 14, 4, 8, 4, { kelvin: 2800 });
  b.downlights(-14, -4, -10, 4, 8, 4, { kelvin: 2800 });
  b.wash(face('z', Z0, 1, 4), X0, X1, 8);
  b.spawn([0, 1.62, -20], Math.PI, 0.04);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 2. Romanticism to Realism: a tall hall with a ramp up to a mezzanine.

export function romanticismRealism(): GalleryDoc {
  const b = new Builder('Romanticism to Realism', 'meadow', 17.25);
  const green = S('plaster', '#5a786b');
  const X0 = -8, X1 = 8, Z0 = -16, Z1 = 16;
  b.floor(X0, Z0, X1, Z1, 0, S('walnut'));
  // South wall with the entrance; west wall gets a clerestory at the top.
  // Grand 4 x 4 m doorway in the south wall.
  b.wall(X0, Z0, X1, Z0, 0, 1, green, { 4: 'none', 6: 'none' });
  b.wall(X0, Z0, X1, Z0, 2, 1, green, { 4: 'none', 6: 'none' });
  b.piece('door4', 4, 0, Z0, 0, green);
  for (const y of [4, 6]) b.wall(X0, Z0, X1, Z0, y, 1, green);
  for (const y of [0, 2, 4]) b.wall(X0, Z0, X0, Z1, y, 1, green);
  b.wall(X0, Z0, X0, Z1, 6, 1, green, Object.fromEntries(Array.from({ length: 16 }, (_, i) => [Z0 + i * 2, 'glass'])) as Open);
  for (const y of [0, 2, 4, 6]) b.wall(X0, Z1, X1, Z1, y, 1, green);
  for (const y of [0, 2, 4, 6]) b.wall(X1, Z0, X1, Z1, y, 1, green);
  b.ceiling(X0, Z0, X1, Z1, 8, S('plaster', '#f3efe6'));

  // Mezzanine along the east side, reached by one long 4 m ramp along the south wall.
  b.floor(2, Z0, X1, Z1, 4, S('walnut'));
  b.piece('ramp4', -6, 0, -16, 1, S('concrete'));
  b.railing(2, -12, 2, 16, 4);

  // The big history paintings fill the tall west wall.
  b.row(['may3', 'medusa', 'liberty'], face('x', X0, 1, 0), -13.5, 15.5, 'gilded', { light: false });
  b.row(['horatii'], face('z', Z1, -1, 0), -7.6, 1.6, 'gilded', { light: false });
  // The low gallery under the mezzanine.
  b.row(['swing', 'cythera', 'marat', 'shalott', 'ophelia', 'desespere'], face('x', X1, -1, 0), -13.5, 15.6, 'gilded');
  // Landscapes on the mezzanine.
  b.row(['wanderer', 'temeraire', 'haywain', 'oxbow', 'gleaners'], face('x', X1, -1, 4), -13.6, 15.6, 'walnut');

  b.wash(face('x', X0, 1, 0), Z0, Z1, 8, { intensity: 1.6 });
  // Art spots along the tall west wall.
  for (let z = -12; z <= 14; z += 4) b.fixture('downlight', [-6.5, 8, z], 'ny', { kelvin: 3000, intensity: 1.5 });
  b.wash(face('z', Z1, -1, 0), X0, 2, 8, { intensity: 1.2 });
  b.downlights(2, -14, X1, Z1, 3.8, 4, { kelvin: 2900, intensity: 0.8 });
  b.wash(face('x', X1, -1, 4), Z0 + 2, Z1, 8);
  b.piece('bench', -4, 0, -6, 1, S('oak'));
  b.piece('bench', -4, 0, 4, 1, S('oak'));
  b.spawn([6, 1.62, -24], Math.PI, 0.04);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 3. Impressionism and after: stepped terraces behind a glass front on the sea.

export function impressionismAfter(): GalleryDoc {
  const b = new Builder('Impressionism and After', 'coast', 11);
  const white = S('plaster', '#f6f4ef');
  const X0 = -12, X1 = 12, Z0 = -8, Z1 = 16;
  b.floor(X0, Z0, X1, 0, 0, S('terrazzo'), [], 4);
  b.floor(X0, 0, X1, 8, 2, S('oak'), [], 4);
  b.floor(X0, 8, X1, Z1, 4, S('oak'), [], 4);
  // Risers between the terraces, open where the stairs are.
  b.wall(X0, 0, X1, 0, 0, 1, white, { [-2]: 'none', 0: 'none' });
  b.wall(X0, 8, X1, 8, 2, 1, white, { [-2]: 'none', 0: 'none' });
  for (const x of [-2, 0]) {
    b.piece('stairs', x, 0, -4, 0, S('oak'));
    b.piece('stairs', x, 2, 4, 0, S('oak'));
  }
  b.railing(X0, 0, X1, 0, 2, [-2, 0]);
  b.railing(X0, 8, X1, 8, 4, [-2, 0]);
  // Glass front facing the sea; solid white sides and back.
  // Glass front with one grand 4 x 4 m doorway in the middle.
  const front = (y: number) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [X0 + i * 2, y < 4 && (i === 5 || i === 6) ? 'none' : 'glass'])) as Open;
  for (const y of [0, 2, 4, 6]) b.wall(X0, Z0, X1, Z0, y, 1, white, front(y));
  b.piece('door4', -2, 0, Z0, 0, white);
  // Solid sides and back in 4 x 4 m panels.
  b.wall(X0, Z0, X0, Z1, 0, 2, white, {}, {}, 4);
  b.wall(X1, Z0, X1, Z1, 0, 2, white, {}, {}, 4);
  b.wall(X0, Z1, X1, Z1, 0, 2, white, {}, {}, 4);
  b.ceiling(X0, Z0, X1, Z1, 8, S('plaster'), [], 4);

  b.row(['jatte', 'waterlilies', 'gauguin'], face('z', Z1, -1, 4), -11.6, 11.6, 'none');
  b.row(['kandinsky'], face('x', X0, 1, 0), -7.6, -0.4, 'white');
  b.hang('impression', face('z', 0, -1, 0), -7, 'white', { cy: 1.15 });
  b.hang('cardplayers', face('z', 8, -1, 2), 7, 'oak', { cy: 3.15 });
  b.row(['moulin', 'rainy'], face('x', X0, 1, 2), 0.4, 7.6, 'black');
  b.row(['scream', 'adele'], face('x', X0, 1, 4), 8.4, 15.6, 'black');
  b.row(['danceclass', 'folies'], face('x', X1, -1, 0), -7.6, -0.4, 'white');
  b.row(['sunflowers', 'bedroom'], face('x', X1, -1, 2), 0.4, 7.6, 'oak');
  b.row(['stvictoire'], face('x', X1, -1, 4), 8.4, 15.6, 'oak');

  b.wash(face('x', X0, 1, 0), Z0, Z1, 8);
  b.wash(face('x', X1, -1, 0), Z0, Z1, 8);
  b.wash(face('z', Z1, -1, 4), X0, X1, 8);
  b.downlights(X0, Z0, X1, Z1, 8, 6, { kelvin: 4000, intensity: 0.8 });
  b.piece('bench', -1, 0, -6, 0, S('oak'));
  b.piece('bench', -8, 2, 3, 0, S('oak'));
  b.piece('bench', 6, 4, 11, 0, S('oak'));
  b.spawn([0, 1.62, -18], Math.PI, 0.05);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 4. Japanese prints: three stacked pavilions with balconies under wide eaves.

export function japanesePrints(): GalleryDoc {
  const b = new Builder('Japanese Prints', 'meadow', 7.2);
  const paper = S('plaster', '#efe6d2');
  const timber = S('walnut', '#ffffff');
  // Level 0
  b.floor(-8, -8, 8, 8, 0, timber, [], 4);
  band(b, -8, -8, 8, 8, 0, paper, { s: { [-2]: 'none', 0: 'none' } });
  band(b, -8, -8, 8, 8, 2, paper, { s: { [-2]: 'none', 0: 'none' } });
  b.piece('door4', -2, 0, -8, 0, paper);
  // One grand timber stair up to the first deck.
  b.piece('stairs4', 2, 0, -4, 0, timber);
  // Level 1: deck with eaves, smaller room.
  b.floor(-10, -10, 10, 10, 4, timber, [[2, -4, 6, 4]]);
  b.railing(2, -4, 2, 4, 4, [], timber);
  b.railing(2, -4, 6, -4, 4, [], timber);
  band(b, -6, -6, 6, 6, 4, paper, { s: { [-2]: 'none', 0: 'none' } });
  band(b, -6, -6, 6, 6, 6, paper, { s: { [-2]: 'none', 0: 'none' } });
  b.piece('door4', -2, 4, -6, 0, paper);
  b.railing(-10, -10, 10, -10, 4, [], timber);
  b.railing(-10, 10, 10, 10, 4, [], timber);
  b.railing(-10, -10, -10, 10, 4, [], timber);
  b.railing(10, -10, 10, 10, 4, [], timber);
  b.piece('stairs', -4, 4, -6, 0, timber);
  b.piece('stairs', -4, 6, -2, 0, timber);
  // Level 2
  b.floor(-8, -8, 8, 8, 8, timber, [[-4, -2, -2, 2]]);
  b.railing(-2, -2, -2, 2, 8, [], timber);
  b.railing(-4, -2, -2, -2, 8, [], timber);
  band(b, -4, -4, 4, 4, 8, paper, { s: { 0: 'door' } });
  band(b, -4, -4, 4, 4, 10, paper);
  b.railing(-8, -8, 8, -8, 8, [], timber);
  b.railing(-8, 8, 8, 8, 8, [], timber);
  b.railing(-8, -8, -8, 8, 8, [], timber);
  b.railing(8, -8, 8, 8, 8, [], timber);
  b.ceiling(-6, -6, 6, 6, 12, timber);
  // Stepped timber roof.
  b.floor(-4, -4, 4, 4, 13, timber);
  b.floor(-2, -2, 2, 2, 14, timber);
  // Timber posts under the eaves.
  for (const [x, z] of [[-10, -10], [9, -10], [-10, 9], [9, 9]]) b.column(x, z, 0, 2, timber);
  for (const [x, z] of [[-8, -8], [7, -8], [-8, 7], [7, 7]]) b.column(x, z, 4, 2, timber);
  for (const [x, z] of [[-6, -6], [5, -6], [-6, 5], [5, 5]]) b.column(x, z, 8, 2, timber);

  // Prints, true size, with picture lights.
  // Prints hang in tight groups, as in a print room.
  b.row(['wave', 'redfuji', 'thunder'], face('z', 8, -1, 0), -2.4, 2.4, 'oak');
  b.row(['kirifuri', 'ejiri'], face('x', -8, 1, 0), -1.8, 1.8, 'oak');
  b.row(['shower', 'kambara'], face('z', 6, -1, 4), -1.8, 1.8, 'oak');
  b.row(['plum', 'fireworks'], face('x', -6, 1, 4), 0.2, 3.8, 'oak');
  b.row(['beauties', 'sharaku'], face('z', 4, -1, 8), -1.8, 1.8, 'oak');
  b.row(['takiyasha'], face('x', 4, -1, 8), -1.4, 1.4, 'oak');

  b.fixture('pendant', [0, 3.8, 0], 'ny', { drop: 1.2, kelvin: 2300 });
  b.fixture('pendant', [-3, 3.8, 3], 'ny', { drop: 1.2, kelvin: 2300 });
  b.fixture('pendant', [0, 7.8, 2], 'ny', { drop: 1, kelvin: 2300 });
  b.fixture('pendant', [1, 12, 1], 'ny', { drop: 1, kelvin: 2300 });
  b.wash(face('z', 8, -1, 0), -8, 8, 3.8, { kelvin: 2700, intensity: 0.45 });
  b.wash(face('z', 6, -1, 4), -6, 6, 7.8, { kelvin: 2700, intensity: 0.45 });
  b.spawn([0, 1.62, -18], Math.PI, 0.1);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 5. Women artists: an atrium tower, one era per floor, with a roof terrace.

export function womenArtists(): GalleryDoc {
  const b = new Builder('Women Artists', 'bigCity', 19.4);
  const X0 = -12, X1 = 12, Z0 = -12, Z1 = 12;
  const atrium: [number, number, number, number] = [-4, -4, 4, 4];
  const colours = [S('plaster', '#8a5468'), S('plaster', '#8fa08a'), S('plaster', '#f2efe8')];
  const glassTop: Open = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [X0 + i * 2, 'glass'])) as Open;

  b.floor(X0, Z0, X1, Z1, 0, S('terrazzo', '#d9d4cc'));
  // Light polished concrete: pale floors above mean bright ceilings below.
  // Grand stairs climb along the glass front: west to east, east to west, then west again.
  const westStair: [number, number, number, number] = [-10, -12, -2, -8];
  const eastStair: [number, number, number, number] = [2, -12, 10, -8];
  b.floor(X0, Z0, X1, Z1, 4, S('concrete', '#f1ede6'), [atrium, westStair]);
  b.floor(X0, Z0, X1, Z1, 8, S('concrete', '#f1ede6'), [atrium, eastStair]);
  b.floor(X0, Z0, X1, Z1, 12, S('terrazzo', '#cfcac2'), [atrium, westStair]);
  for (let f = 0; f < 3; f++) {
    const y = f * 4;
    const door: Open = f === 0 ? { [-2]: 'none', 0: 'none' } : {};
    band(b, X0, Z0, X1, Z1, y, colours[f], { s: door });
    // The upper half of each storey: glass on the south front, solid elsewhere.
    band(b, X0, Z0, X1, Z1, y + 2, colours[f], { s: { ...glassTop, ...door } });
  }
  b.piece('door4', -2, 0, Z0, 0, colours[0]);
  b.piece('stairs4', -10, 0, Z0, 1, S('concrete'));
  b.piece('stairs4', 2, 4, Z0, 3, S('concrete'));
  b.piece('stairs4', -10, 8, Z0, 1, S('concrete'));
  for (const y of [4, 8, 12]) {
    b.railing(-4, -4, 4, -4, y);
    b.railing(-4, 4, 4, 4, y);
    b.railing(-4, -4, -4, 4, y);
    b.railing(4, -4, 4, 4, y);
  }
  // Guard the stair openings (the top end of each stair stays open).
  for (const y of [4, 12]) {
    b.railing(-10, -8, -2, -8, y);
    b.railing(-10, -12, -10, -8, y);
  }
  b.railing(2, -8, 10, -8, 8);
  b.railing(10, -12, 10, -8, 8);
  // Roof terrace.
  b.railing(X0, Z0, X1, Z0, 12);
  b.railing(X0, Z1, X1, Z1, 12);
  b.railing(X0, Z0, X0, Z1, 12);
  b.railing(X1, Z0, X1, Z1, 12);
  b.piece('bench', -1, 12, 7, 0, S('oak'));
  b.piece('bench', 6, 12, -9, 0, S('oak'));
  b.piece('plinth', 7, 12, 7, 0, S('plaster'));

  // 1500s–1700s on the ground floor, with Bonheur's huge Horse Fair.
  b.row(['judith', 'bonheur', 'sofonisba'], face('z', Z1, -1, 0), -11.6, 11.6, 'gilded');
  b.row(['fontana', 'leyster'], face('x', X0, 1, 0), -11.4, 11.4, 'gilded');
  b.row(['peeters', 'ruysch'], face('x', X1, -1, 0), -11.4, 11.4, 'walnut');
  // 1780s–1890s.
  b.row(['vigee', 'labille', 'kauffman'], face('z', Z1, -1, 4), -11.6, 11.6, 'gilded');
  b.row(['cassatt', 'morisot'], face('x', X0, 1, 4), -11.4, 11.4, 'white');
  b.row(['gonzales'], face('x', X1, -1, 4), -11.4, 11.4, 'black');
  // Early modern.
  b.row(['afklint'], face('z', Z1, -1, 8), -11.6, 11.6, 'none');
  b.row(['valadon'], face('x', X0, 1, 8), -11.4, 11.4, 'black');
  b.row(['modersohn'], face('x', X1, -1, 8), -11.4, 11.4, 'white');

  for (const y of [3.8, 7.8, 11.8]) {
    b.wash(face('z', Z1, -1, 0), X0, X1, y, { intensity: 1.6 });
    b.wash(face('x', X0, 1, 0), Z0, Z1, y, { intensity: 1.4 });
    b.wash(face('x', X1, -1, 0), Z0, Z1, y, { intensity: 1.4 });
    b.downlights(X0, -8, X1, -4, y, 6, { kelvin: 3200, intensity: 1.3 });
    b.downlights(X0, 6, X1, Z1, y, 6, { kelvin: 3200, intensity: 1.3 });
  }
  // Uplight strips around the roof edge.
  for (let u = X0 + 1; u < X1; u += 4) {
    b.fixture('strip', [u, 12, Z0 + 0.15], 'py', { axis: 0, kelvin: 2700, intensity: 0.7 });
    b.fixture('strip', [u, 12, Z1 - 0.15], 'py', { axis: 0, kelvin: 2700, intensity: 0.7 });
  }
  b.spawn([0, 1.62, -20], Math.PI, 0.08);
  return b.doc;
}

export interface Preset {
  id: string;
  title: string;
  blurb: string;
  build: () => GalleryDoc;
}

export const PRESETS: Preset[] = [
  { id: 'renaissance', title: 'Renaissance to Baroque', blurb: 'A palazzo around an open cortile. Van Eyck to Botticelli below, Caravaggio and Velázquez in the loggia above.', build: renaissanceBaroque },
  { id: 'romantic', title: 'Romanticism to Realism', blurb: 'A tall green hall for The Raft of the Medusa, with a ramp to a mezzanine of landscapes.', build: romanticismRealism },
  { id: 'impressionism', title: 'Impressionism and After', blurb: 'Three terraces behind a glass front on the sea, from Monet to Kandinsky.', build: impressionismAfter },
  { id: 'japan', title: 'Japanese Prints', blurb: 'Three stacked timber pavilions with deep eaves, for Hokusai, Hiroshige and Utamaro at true size.', build: japanesePrints },
  { id: 'women', title: 'Women Artists', blurb: 'An atrium tower, one era per floor, from Artemisia Gentileschi to Hilma af Klint, with a roof terrace over the city.', build: womenArtists },
];
