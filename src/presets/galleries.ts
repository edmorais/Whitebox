import type { GalleryDoc, MaterialId, PieceKind } from '../core/types';
import { Builder, type WallFace } from './builder';

// Nine preset galleries. Each is a small building that uses height: courtyards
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


const leaf = (color: string) => ({ mat: 'concrete' as MaterialId, color });
const pot = (mat: MaterialId = 'terrazzo', color = '#5d8a45') => ({ mat, color });

/** Trees (or pines) at each of the given cells. */
function grove(b: Builder, kind: 'tree' | 'pine', y: number, cells: [number, number][], color: string) {
  for (const [x, z] of cells) b.piece(kind, x, y, z, 0, leaf(color));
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
  // The cortile: a parterre of clipped hedges, benches, and citrus in pots.
  b.piece('bench', -1, 0, -2, 0, S('walnut'));
  b.piece('bench', -1, 0, 1, 0, S('walnut'));
  for (const [x, z] of [[-5, -3], [3, -3], [-5, 2], [3, 2]]) b.piece('hedge', x, 0, z, 0, pot('terrazzo', '#4e7a3c'));
  for (const [x, z] of [[-6, -4], [5, -4], [-6, 3], [5, 3]]) b.piece('plant', x, 0, z, 0, pot('brick', '#5f8c46'));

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
  // A deep cornice crowns the palazzo, and cypresses flank the gate.
  const cornice = S('marble', '#ece3d1');
  for (let x = -15; x <= 14; x++) { b.piece('floorSmall', x, 8.2, -13, 0, cornice); b.piece('floorSmall', x, 8.2, 12, 0, cornice); }
  for (let z = -12; z <= 11; z++) { b.piece('floorSmall', -15, 8.2, z, 0, cornice); b.piece('floorSmall', 14, 8.2, z, 0, cornice); }
  grove(b, 'pine', 0, [[-7, -18], [5, -18], [-11, -18], [9, -18]], '#334f36');
  // A desk inside the entrance, sofas facing the north walls on both floors.
  b.piece('desk', -5, 0, -9, 0, S('walnut'));
  for (const y of [0, 4]) { b.piece('sofa', -9, y, 8, 2, S('walnut', '#7a2a24')); b.piece('sofa', 5, y, 8, 2, S('walnut', '#7a2a24')); }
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
  // Sofas face the history paintings on the tall west wall.
  b.piece('sofa', -4, 0, -6, 1, S('walnut', '#3f4f3a'));
  b.piece('sofa', -4, 0, 4, 1, S('walnut', '#3f4f3a'));
  // Pilasters articulate the long walls, and a porch on columns covers the doorway.
  for (let z = -14; z <= 14; z += 4) { b.column(-9, z, 0, 4, S('plaster', '#6b8a7c')); b.column(8, z, 0, 4, S('plaster', '#6b8a7c')); }
  b.floor(2, -20, 8, -16, 4, S('plaster', '#5a786b'));
  for (const x of [2, 7]) b.column(x, -20, 0, 2, S('marble', '#e8e2d6'));
  // A hedged path from the meadow, and oaks around the hall, as in Constable.
  for (let z = -30; z <= -22; z += 2) { b.piece('hedge', 1, 0, z, 1, pot('concrete', '#557a3e')); b.piece('hedge', 10, 0, z, 1, pot('concrete', '#557a3e')); }
  grove(b, 'tree', 0, [[-16, -10], [-19, 4], [14, -6], [16, 10], [-13, 22], [6, 24], [-22, -22]], '#5b8a3f');
  b.piece('plant', -7, 0, 14, 0, pot());
  b.piece('plant', 6, 4, 14, 0, pot());
  b.piece('plant', 6, 4, -11, 0, pot());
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
  // Sofas face the sea on the lowest terrace and the big canvases above.
  b.piece('sofa', -9, 0, -5, 0, S('oak', '#3d5d7a'));
  b.piece('sofa', 6, 0, -5, 0, S('oak', '#3d5d7a'));
  b.piece('sofa', 6, 2, 4, 2, S('oak', '#3d5d7a'));
  b.piece('sofa', -6, 4, 11, 2, S('oak', '#3d5d7a'));
  b.piece('sofa', 4, 4, 11, 2, S('oak', '#3d5d7a'));
  for (const [x, y, z] of [[-11, 0, -7], [10, 0, -7], [-11, 2, 6], [10, 4, 14]]) b.piece('plant', x, y, z, 0, pot());
  // The roof reaches out past the glass as a canopy on slender columns.
  b.ceiling(X0, -12, X1, Z0, 8, S('plaster'), [], 4);
  for (const x of [-12, -5, 4, 11]) b.column(x, -12, 0, 4, S('metal', '#e4e4e4'));
  // Pines along the shore.
  grove(b, 'pine', 0, [[-18, -6], [16, -4], [-19, 8], [17, 10], [-14, 22], [10, 22]], '#3f6a45');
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
  // A garden: maples in autumn colour, pines, and clipped hedges by the path.
  b.piece('tree', -15, 0, -6, 0, leaf('#a8432f'));
  b.piece('tree', 13, 0, 2, 0, leaf('#c9683a'));
  b.piece('tree', -13, 0, 12, 0, leaf('#b5513a'));
  grove(b, 'pine', 0, [[-19, -15], [15, -16], [-21, 4], [18, 12], [-5, 19], [5, 21]], '#36583a');
  for (let z = -26; z <= -14; z += 2) { b.piece('hedge', -5, 0, z, 1, pot('concrete', '#4a6f3d')); b.piece('hedge', 4, 0, z, 1, pot('concrete', '#4a6f3d')); }
  b.spawn([0, 1.62, -18], Math.PI, 0.1);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 5. Women artists: an atrium tower, one era per floor, with a roof terrace.

export function womenArtists(): GalleryDoc {
  const b = new Builder('Women Artists', 'bigCity', 15.6);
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
  // A tree rising through the atrium, sofas on every floor, a desk at the door.
  b.piece('tree', -1, 0, -1, 0, leaf('#5f8f45'));
  for (const y of [0, 4, 8]) { b.piece('sofa', -6, y, 7, 2, S('walnut', '#8a5468')); b.piece('sofa', 3, y, 7, 2, S('walnut', '#8a5468')); }
  b.piece('desk', 4, 0, -10, 0, S('oak'));
  // An entrance canopy on columns.
  b.floor(-4, -16, 4, Z0, 4, colours[0]);
  for (const x of [-4, 3]) b.column(x, -16, 0, 2, S('metal', '#d9d6d0'));
  // The roof garden.
  grove(b, 'tree', 12, [[-10, 8], [7, 8], [7, -6]], '#5f8f45');
  for (const x of [-6, -4, -2, 0, 2, 4]) b.piece('hedge', x, 12, 10, 0, pot('concrete', '#4f7a3c'));
  b.piece('bench', -1, 12, 6, 0, S('oak'));
  b.piece('bench', 6, 12, -9, 0, S('oak'));
  for (const [x, z] of [[-11, -7], [10, 1], [-11, 3]]) b.piece('plant', x, 12, z, 0, pot());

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


// ---------------------------------------------------------------------------
// 6. Toward Abstraction: a white cube with a square spiral of ramps around an
//    open void, climbing past the works to the Black Square at the top.

export function towardAbstraction(): GalleryDoc {
  const b = new Builder('Toward Abstraction', 'bigCity', 12.5);
  b.doc.look = 'model';
  const white = S('plaster', '#f7f6f2');
  const deck = S('concrete', '#e9e7e2');
  const ramp = S('concrete', '#dcd9d2');
  const X0 = -12, X1 = 12, Z0 = -12, Z1 = 12;
  const hollow: [number, number, number, number] = [-8, -8, 8, 8];
  const rampS: [number, number, number, number] = [-4, -12, 4, -8];
  const rampN: [number, number, number, number] = [-4, 8, 4, 12];

  b.floor(X0, Z0, X1, Z1, 0, deck, [], 4);
  // Three storeys of 4 m panels; the way in is on the west side.
  for (const y of [0, 4, 8]) {
    b.wall(X0, Z0, X1, Z0, y, 1, white, {}, {}, 4);
    b.wall(X0, Z1, X1, Z1, y, 1, white, {}, {}, 4);
    b.wall(X1, Z0, X1, Z1, y, 1, white, {}, {}, 4);
    b.wall(X0, Z0, X0, Z1, y, 1, white, y === 0 ? { [-4]: 'none' } : {}, {}, 4);
  }
  b.piece('door4', X0, 0, -4, 1, white);
  // Ring floors around the void, each with an opening over its ramp.
  b.floor(X0, Z0, X1, Z1, 4, deck, [hollow, rampS], 4);
  b.floor(X0, Z0, X1, Z1, 8, deck, [hollow, rampN], 4);
  b.ceiling(X0, Z0, X1, Z1, 12, S('plaster', '#fbfaf7'), [hollow], 4);
  // The spiral: up the south side heading east, then up the north side heading west.
  b.piece('ramp4', -4, 0, -12, 1, ramp);
  b.piece('ramp4', -4, 4, 8, 3, ramp);
  for (const y of [4, 8]) {
    b.railing(-8, -8, 8, -8, y);
    b.railing(-8, 8, 8, 8, y);
    b.railing(-8, -8, -8, 8, y);
    b.railing(8, -8, 8, 8, y);
  }
  b.railing(-4, -12, -4, -8, 4);
  b.railing(4, 8, 4, 12, 8);
  // One tree in the void, under the open sky; black sofas facing the big canvases.
  b.piece('tree', -1, 0, -1, 0, leaf('#6a9a52'));
  b.piece('sofa', -5, 0, 4, 2, S('metal', '#1d1d1f'));
  b.piece('sofa', 3, 0, 4, 2, S('metal', '#1d1d1f'));
  b.piece('desk', -10, 0, 3, 1, S('plaster', '#f7f6f2'));

  // Ground floor: the big canvases.
  b.row(['kcomp8', 'kimpro', 'kyrb'], face('z', Z1, -1, 0), -11.4, 11.4, 'none');
  b.row(['cityrises', 'fate'], face('x', X1, -1, 0), -11.4, 11.4, 'none');
  b.row(['grispicasso'], face('z', Z0, 1, 0), -11.6, -4.4, 'white');
  b.row(['bluehorse'], face('z', Z0, 1, 0), 4.4, 11.6, 'white');
  // Beside the first ramp, rising with it.
  b.hang('suprem', face('z', Z0, 1, 0), -1.6, 'none', { cy: 0.8 + 1.7 });
  b.hang('popova', face('z', Z0, 1, 0), 2.2, 'none', { cy: 3.1 + 1.6 });
  // First ring.
  b.row(['windows', 'senecio', 'castle'], face('x', X1, -1, 4), -11.4, 11.4, 'white');
  b.row(['legercity'], face('z', Z0, 1, 4), 4.4, 11.6, 'none');
  b.hang('mrby', face('z', Z1, -1, 4), 0, 'none', { cy: 6 + 1.6 });
  // Top ring: Mondrian's tree turning abstract, and the Black Square alone.
  b.row(['mgray'], face('x', X0, 1, 8), -11.4, 11.4, 'white');
  b.hang('blacksq', face('z', Z0, 1, 8), 0, 'none');

  for (const [y, top] of [[0, 3.85], [4, 7.85], [8, 11.85]] as const) {
    b.wash(face('z', Z1, -1, y), X0, X1, top, { kelvin: 4000 });
    b.wash(face('z', Z0, 1, y), X0, X1, top, { kelvin: 4000 });
    b.wash(face('x', X1, -1, y), Z0, Z1, top, { kelvin: 4000 });
    b.wash(face('x', X0, 1, y), Z0, Z1, top, { kelvin: 4000 });
  }
  // A plaza of trees in hedged planters.
  grove(b, 'tree', 0, [[-26, -16], [-26, 10], [20, -16], [20, 10], [-6, 20], [4, 20]], '#5f8f45');
  for (const z of [-10, -8, 0, 2]) b.piece('hedge', -16, 0, z, 1, pot('concrete', '#4f7a3c'));
  b.spawn([-20, 1.62, -2], -Math.PI / 2, 0.04);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 7. Ink and Gold: a courtyard house in the desert. Long scrolls on one long
//    wall, a garden stair to the roof, and a lapis tower room for miniatures.

export function inkAndGold(): GalleryDoc {
  const b = new Builder('Ink and Gold', 'desert', 17.4);
  const sand = S('plaster', '#e3d2b4');
  const lapis = S('plaster', '#2f4a7a');
  const X0 = -14, X1 = 14, Z0 = -14, Z1 = 14;
  const court: [number, number, number, number] = [-6, -6, 6, 6];

  b.floor(X0, Z0, X1, Z1, 0, S('walnut'), [court]);
  b.floor(-6, -6, 6, 6, 0, S('terrazzo', '#d8c3a0'));
  // Outer walls, one 4 m storey, with a gate in the south.
  b.wall(X0, Z0, X1, Z0, 0, 1, sand, { [-2]: 'none' }, {}, 4);
  b.wall(X0, Z1, X1, Z1, 0, 1, sand, {}, {}, 4);
  b.wall(X0, Z0, X0, Z1, 0, 1, sand, {}, {}, 4);
  b.wall(X1, Z0, X1, Z1, 0, 1, sand, {}, {}, 4);
  b.piece('door4', -2, 0, Z0, 0, sand);
  // Glass around the garden, with a way through on each side (the north one
  // is left open to the full height for the stair).
  const glassSide = (x0: number, z0: number, x1: number, z1: number, tall: boolean) => {
    for (const y of [0, 2]) {
      const alongX = z0 === z1;
      const a = alongX ? x0 : z0;
      const open: Record<number, PieceKind | 'none'> = {};
      for (let s = a; s < (alongX ? x1 : z1); s += 2) open[s] = (s === -2 || s === 0) && (y === 0 || tall) ? 'none' : 'glass';
      b.wall(x0, z0, x1, z1, y, 1, {}, open);
    }
  };
  glassSide(-6, -6, 6, -6, false);
  glassSide(-6, 6, 6, 6, true);
  glassSide(-6, -6, -6, 6, false);
  glassSide(6, -6, 6, 6, false);
  // The roof is a terrace; a stair rises from the garden to it.
  b.floor(X0, Z0, X1, Z1, 4, S('terrazzo', '#cdb894'), [court]);
  b.piece('stairs4', -2, 0, -2, 0, S('terrazzo', '#cdb894'));
  b.railing(X0, Z0, X1, Z0, 4);
  b.railing(X1, Z0, X1, Z1, 4);
  b.railing(-6, Z1, X1, Z1, 4);
  b.railing(X0, Z0, X0, 6, 4);
  b.railing(-6, -6, 6, -6, 4);
  b.railing(-6, 6, 6, 6, 4, [-2, 0]);
  b.railing(-6, -6, -6, 6, 4);
  b.railing(6, -6, 6, 6, 4);
  // A lapis tower room on the roof, its window to the west and the sunset.
  b.wall(X0, 6, X0, Z1, 4, 1, lapis, { 10: 'window4' }, {}, 4);
  b.wall(X0, Z1, -6, Z1, 4, 1, lapis, {}, {}, 4);
  b.wall(-6, 6, -6, Z1, 4, 1, lapis, {}, {}, 4);
  b.wall(X0, 6, -6, 6, 4, 1, lapis, { [-10]: 'none' }, {}, 4);
  b.piece('door4', -10, 4, 6, 0, lapis);
  b.floor(X0, 6, -6, Z1, 8, S('terrazzo', '#cdb894'), [], 4);
  // The garden.
  // Fruit trees in the corners of the garden.
  grove(b, 'tree', 0, [[-5, -5], [3, -5], [-5, 3], [3, 3]], '#6f8f45');
  b.piece('bench', -5, 0, -1, 1, S('walnut'));
  b.piece('bench', 4, 0, -1, 1, S('walnut'));

  // Handscrolls along the north wall, unrolled at eye height.
  b.row(['xiaoxiang', 'qingming', 'hanxizai', 'fuchun'], face('z', Z1, -1, 0), -13.6, 13.6, 'none', { light: false });
  // The great Song hanging scrolls either side of the gate.
  b.row(['fankuan'], face('z', Z0, 1, 0), -13.6, -2.6, 'walnut', { light: false });
  b.row(['guoxi'], face('z', Z0, 1, 0), 2.6, 13.6, 'walnut', { light: false });
  // More hanging scrolls to the west.
  b.row(['riverbank', 'licheng', 'listenqin', 'rongxi'], face('x', X0, 1, 0), -13, 13, 'walnut');
  // Album leaves to the east, and a Mughal painting; Persian miniatures up in the tower.
  b.row(['mayuan', 'lamplight', 'cranes'], face('x', X1, -1, 0), -13, 4, 'walnut');
  b.hang('sufi', face('x', X1, -1, 0), 9, 'gilded', { scale: 1.6 });
  b.row(['yusuf', 'rezalovers'], face('z', Z1, -1, 4), -13.6, -6.4, 'gilded', { scale: 1.6 });

  // The scroll wall gets extra light: long works have no picture lights of their own.
  b.wash(face('z', Z1, -1, 0), X0, X1, 3.85, { kelvin: 3400, intensity: 2.2 });
  b.wash(face('z', Z0, 1, 0), X0, X1, 3.85, { kelvin: 3200, intensity: 1.15 });
  b.wash(face('x', X0, 1, 0), Z0, Z1, 3.85, { kelvin: 3200, intensity: 1.15 });
  b.wash(face('x', X1, -1, 0), Z0, Z1, 3.85, { kelvin: 3200, intensity: 1.15 });
  b.fixture('pendant', [-10, 8, 10], 'ny', { drop: 1.4, kelvin: 2600, intensity: 0.9 });
  // Plants on the roof terrace, and a few trees outside the walls.
  for (const [x, z] of [[12, -13], [12, 12], [-3, 12], [3, -13]]) b.piece('plant', x, 4, z, 0, pot('terrazzo', '#6b8f45'));
  grove(b, 'tree', 0, [[-32, -12], [20, -22], [-26, 6], [22, 10]], '#7a8f48');
  b.spawn([0, 1.62, -22], Math.PI, 0.05);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 8. Northern Renaissance: a stone nave lit from a clerestory, with two-storey
//    aisles behind an arcade, and the Ghent Altarpiece at the far end.

export function northernRenaissance(): GalleryDoc {
  const b = new Builder('Northern Renaissance', 'alpine', 9.5);
  const stone = S('concrete', '#d8cfbf');
  const X0 = -12, X1 = 12, Z0 = -20, Z1 = 20;
  const stairHole: [number, number, number, number] = [-12, -18, -8, -10];

  b.floor(X0, Z0, X1, Z1, 0, S('marble', '#eee8dc'), [], 4);
  // South front: 8 m across the aisles, 12 m at the nave, with a grand door.
  for (const y of [0, 2, 4, 6]) b.wall(X0, Z0, X1, Z0, y, 1, stone, y < 4 ? { [-2]: 'none', 0: 'none' } : {});
  b.piece('door4', -2, 0, Z0, 0, stone);
  for (const y of [8, 10]) b.wall(-6, Z0, 6, Z0, y, 1, stone);
  // Aisle walls and the apse wall.
  for (const y of [0, 4]) {
    b.wall(X0, Z0, X0, Z1, y, 1, stone, {}, {}, 4);
    b.wall(X1, Z0, X1, Z1, y, 1, stone, {}, {}, 4);
    b.wall(X0, Z1, X1, Z1, y, 1, stone, {}, {}, 4);
  }
  b.wall(-6, Z1, 6, Z1, 8, 1, stone);
  b.wall(-6, Z1, 6, Z1, 10, 1, stone);
  // Clerestory: the nave walls rise above the aisle roofs, pierced by tall windows.
  const lights: Record<number, PieceKind | 'none'> = { [-16]: 'window4', [-8]: 'window4', 0: 'window4', 8: 'window4' };
  b.wall(-6, Z0, -6, Z1, 8, 1, stone, lights, {}, 4);
  b.wall(6, Z0, 6, Z1, 8, 1, stone, lights, {}, 4);
  b.ceiling(-6, Z0, 6, Z1, 12, S('walnut'), [], 4);
  b.floor(X0, Z0, -6, Z1, 8, stone);
  b.floor(6, Z0, X1, Z1, 8, stone);
  // Upper galleries over the aisles, behind an arcade of columns.
  b.floor(X0, Z0, -6, Z1, 4, S('oak'), [stairHole]);
  b.floor(6, Z0, X1, Z1, 4, S('oak'));
  for (let z = -18; z <= 18; z += 4) {
    for (const x of [-7, 6]) { b.column(x, z, 0, 2, S('marble', '#e4ddcf')); b.column(x, z, 4, 2, S('marble', '#e4ddcf')); }
  }
  b.railing(-6, Z0, -6, Z1, 4);
  b.railing(6, Z0, 6, Z1, 4);
  b.piece('stairs4', -12, 0, -18, 0, stone);
  b.railing(-8, -18, -8, -10, 4);
  b.railing(-12, -18, -8, -18, 4);
  // Pews.
  for (let z = -12; z <= 8; z += 4) { b.piece('bench', -4, 0, z, 0, S('walnut')); b.piece('bench', 2, 0, z, 0, S('walnut')); }

  // The altarpiece closes the nave.
  b.hang('ghent', face('z', Z1, -1, 0), 0, 'gilded', { light: false });
  // Aisles, ground floor: the large panels.
  b.row(['weyden', 'haywaintrip', 'issus'], face('x', X0, 1, 0), -9.4, 19.4, 'gilded');
  b.row(['portinari', 'babel', 'proverbs', 'triumph'], face('x', X1, -1, 0), -19.4, 19.4, 'gilded', { light: false });
  // Upper galleries: portraits and small devotional works, close to the eye.
  b.row(['rolin', 'christus', 'weydenlady', 'hare'], face('x', X0, 1, 4), -9.4, 19.4, 'oak');
  b.row(['adameve', 'moneylender'], face('x', X1, -1, 4), -19.4, 19.4, 'gilded');

  b.wash(face('z', Z1, -1, 0), -6, 6, 11.85, { kelvin: 3000, intensity: 1.8 });
  b.wash(face('x', X1, -1, 0), Z0, Z1, 3.85, { kelvin: 2900 });
  b.wash(face('x', X0, 1, 0), Z0, Z1, 3.85, { kelvin: 2900 });
  b.wash(face('x', X1, -1, 4), Z0, Z1, 7.85, { kelvin: 2900, intensity: 0.9 });
  b.wash(face('x', X0, 1, 4), -10, Z1, 7.85, { kelvin: 2900, intensity: 0.9 });
  for (const z of [-12, -4, 4, 12]) b.fixture('pendant', [0, 12, z], 'ny', { drop: 4, kelvin: 2700, intensity: 1.2 });
  // Architecture: buttresses along the aisles, a bell tower with an open
  // belfry at the south-west corner, and a porch on columns at the door.
  for (let z = -18; z <= 18; z += 4) { b.column(-14, z, 0, 4, stone); b.column(13, z, 0, 4, stone); }
  for (const y of [0, 4, 8, 12]) {
    const belfry: Record<number, PieceKind | 'none'> = y === 12 ? { [-22]: 'window4', [-20]: 'window4' } : {};
    b.wall(-22, -20, -18, -20, y, 1, stone, belfry, {}, 4);
    b.wall(-22, -16, -18, -16, y, 1, stone, belfry, {}, 4);
    b.wall(-22, -20, -22, -16, y, 1, stone, belfry, {}, 4);
    b.wall(-18, -20, -18, -16, y, 1, stone, belfry, {}, 4);
  }
  b.floor(-22, -20, -18, -16, 16, S('walnut'), [], 4);
  b.floor(-21, -19, -19, -17, 17, S('walnut'));
  b.floor(-4, -24, 4, -20, 4, stone);
  for (const x of [-4, 3]) b.column(x, -24, 0, 2, S('marble', '#e4ddcf'));
  // A hedged approach through the snow, and pines around the church.
  for (let z = -34; z <= -26; z += 2) { b.piece('hedge', -6, 0, z, 1, pot('concrete', '#4a6f3d')); b.piece('hedge', 5, 0, z, 1, pot('concrete', '#4a6f3d')); }
  grove(b, 'pine', 0, [[-28, -14], [-30, -2], [-27, 10], [-29, 22], [22, -16], [24, -4], [21, 8], [23, 20], [-12, 26], [-2, 29], [9, 26]], '#3b6340');
  // Inside: a desk by the door, sofas in the aisles, plants by the altarpiece.
  b.piece('desk', 2, 0, -18, 0, S('oak'));
  b.piece('sofa', 9, 0, -7, 3, S('walnut', '#5b2a2e'));
  b.piece('sofa', 9, 0, 7, 3, S('walnut', '#5b2a2e'));
  b.piece('sofa', -10, 0, 1, 1, S('walnut', '#5b2a2e'));
  b.piece('sofa', -10, 0, 11, 1, S('walnut', '#5b2a2e'));
  b.piece('plant', -5, 0, 17, 0, pot('terrazzo'));
  b.piece('plant', 4, 0, 17, 0, pot('terrazzo'));
  b.spawn([0, 1.62, -28], Math.PI, 0.06);
  return b.doc;
}

// ---------------------------------------------------------------------------
// 9. Art Nouveau and Symbolism: a glass-and-iron winter garden by the sea,
//    with green screens under a skylight and a bridge between balconies.

export function artNouveau(): GalleryDoc {
  const b = new Builder('Art Nouveau and Symbolism', 'coast', 16.8);
  const green = S('plaster', '#2f4a3e');
  const iron = S('metal', '#3b4a42');
  const X0 = -16, X1 = 16, Z0 = -10, Z1 = 10;

  b.floor(X0, Z0, X1, Z1, 0, S('terrazzo', '#e7dfcf'), [], 4);
  // Long sides all glass, 8 m high, with the way in on the south.
  for (const y of [0, 2, 4, 6]) {
    const south: Record<number, PieceKind | 'none'> = {};
    const north: Record<number, PieceKind | 'none'> = {};
    for (let s = X0; s < X1; s += 2) { south[s] = y < 4 && (s === -2 || s === 0) ? 'none' : 'glass'; north[s] = 'glass'; }
    b.wall(X0, Z0, X1, Z0, y, 1, {}, south);
    b.wall(X0, Z1, X1, Z1, y, 1, {}, north);
  }
  b.piece('door4', -2, 0, Z0, 0, green);
  // Solid green end walls.
  for (const y of [0, 4]) {
    b.wall(X0, Z0, X0, Z1, y, 1, green, {}, {}, 4);
    b.wall(X1, Z0, X1, Z1, y, 1, green, {}, {}, 4);
  }
  // Balconies along both glass walls, joined by a bridge at the east end.
  b.floor(-6, Z0, X1, -6, 4, S('walnut'));
  b.floor(X0, 6, X1, Z1, 4, S('walnut'));
  b.floor(12, -6, X1, 6, 4, S('walnut'));
  b.piece('stairs4', -14, 0, Z0, 1, S('walnut'));
  b.railing(-6, -6, 12, -6, 4, [], iron);
  b.railing(12, -6, 12, 6, 4, [], iron);
  b.railing(X0, 6, 12, 6, 4, [], iron);
  // Roof with a long skylight over the screens.
  b.ceiling(X0, Z0, X1, Z1, 8, S('plaster', '#f4efe3'), [[-8, -2, 8, 2]], 4);
  // Iron columns along the south glass.
  for (const x of [-2, 6, 14]) { b.column(x, -9, 0, 2, iron); b.column(x, -9, 4, 2, iron); }
  // Freestanding green screens down the middle.
  b.wall(-10, 0, -2, 0, 0, 2, green);
  b.wall(2, 0, 8, 0, 0, 2, green);
  // A true winter garden: trees under the glass, potted plants under the balconies.
  grove(b, 'tree', 0, [[-14, -4], [-14, 2], [9, -4], [9, 2]], '#4f8a4a');
  for (const x of [-12, -6, 0, 6]) b.piece('plant', x, 0, 8, 0, pot('terrazzo', '#5a9150'));
  for (const x of [4, 10]) b.piece('plant', x, 0, -8, 0, pot('terrazzo', '#5a9150'));
  // Sofas face the screens from both sides.
  b.piece('sofa', -7, 0, -4, 2, S('walnut', '#2f5a48'));
  b.piece('sofa', 3, 0, -4, 2, S('walnut', '#2f5a48'));
  b.piece('sofa', -7, 0, 3, 0, S('walnut', '#2f5a48'));
  b.piece('sofa', 3, 0, 3, 0, S('walnut', '#2f5a48'));

  // The screens.
  b.hang('kiss', face('z', 0, 1, 0), -6, 'gilded');
  b.row(['apparition', 'sin'], face('z', 0, -1, 0), -9.8, -2.2, 'gilded');
  b.row(['stairs', 'klimtjudith'], face('z', 0, 1, 0), 2.2, 7.8, 'gilded');
  b.row(['cyclops', 'angel'], face('z', 0, -1, 0), 2.2, 7.8, 'gilded');
  // End walls.
  b.row(['brides', 'khnopff'], face('x', X0, 1, 0), -5.4, 9.4, 'gilded');
  b.row(['isle', 'fisherman'], face('x', X1, -1, 0), -9.4, 9.4, 'gilded', { light: false });
  // Mucha's posters face the bridge, high on the east wall.
  b.row(['gismonda', 'zodiac'], face('x', X1, -1, 4), -5.8, 5.8, 'white');

  b.wash(face('x', X1, -1, 0), Z0, Z1, 3.85, { kelvin: 2800 });
  b.wash(face('x', X0, 1, 0), -6, Z1, 3.85, { kelvin: 2800 });
  b.wash(face('x', X1, -1, 4), -6, 6, 7.85, { kelvin: 2800 });
  for (const x of [-12, -4, 4]) for (const z of [-4, 4]) b.fixture('pendant', [x, 8, z], 'ny', { drop: 2.4, kelvin: 2700, intensity: 1.1 });
  // A garden around the glasshouse.
  grove(b, 'tree', 0, [[-24, -6], [-24, 6], [22, -6], [22, 6]], '#5b8a3f');
  for (let x = -12; x <= 10; x += 2) if (x < -3 || x > 1) b.piece('hedge', x, 0, -14, 0, pot('concrete', '#4f7a3c'));
  b.spawn([0, 1.62, -18], Math.PI, 0.05);
  return b.doc;
}

export interface Preset {
  id: string;
  title: string;
  blurb: string;
  build: () => GalleryDoc;
}

export const PRESETS: Preset[] = [
  { id: 'northern', title: 'Northern Renaissance', blurb: 'A stone nave with a bell tower among snowy pines, lit from a clerestory: the Ghent Altarpiece, Bruegel, Bosch and Dürer in two-storey aisles.', build: northernRenaissance },
  { id: 'renaissance', title: 'Renaissance to Baroque', blurb: 'A corniced palazzo around a cortile of clipped hedges and citrus. Van Eyck to Botticelli below, Caravaggio and Velázquez in the loggia above.', build: renaissanceBaroque },
  { id: 'romantic', title: 'Romanticism to Realism', blurb: 'A tall green hall for The Raft of the Medusa, with a ramp to a mezzanine of landscapes.', build: romanticismRealism },
  { id: 'impressionism', title: 'Impressionism and After', blurb: 'Three terraces behind a glass front on the sea, from Monet to Kandinsky.', build: impressionismAfter },
  { id: 'nouveau', title: 'Art Nouveau and Symbolism', blurb: 'A glass-and-iron winter garden by the sea, planted with trees: Klimt, Moreau and Böcklin on green screens, and Mucha seen from a bridge.', build: artNouveau },
  { id: 'abstraction', title: 'Toward Abstraction', blurb: 'A white cube with a spiral of ramps around an open void and a single tree, climbing from Kandinsky and Marc to Malevich\'s Black Square. Best in the Model look.', build: towardAbstraction },
  { id: 'japan', title: 'Japanese Prints', blurb: 'Three stacked timber pavilions with deep eaves, for Hokusai, Hiroshige and Utamaro at true size.', build: japanesePrints },
  { id: 'inkgold', title: 'Ink and Gold', blurb: 'A courtyard house in the desert at dusk: Song and Yuan handscrolls up to 6 m long, great hanging scrolls, and Persian miniatures in a lapis tower on the roof.', build: inkAndGold },
  { id: 'women', title: 'Women Artists', blurb: 'An atrium tower with a tree at its heart, one era per floor, from Artemisia Gentileschi to Hilma af Klint, and a roof garden over the city.', build: womenArtists },
];
