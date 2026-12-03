// Shared data model for galleries. Everything here is plain JSON, so a gallery
// document can be exported and imported as-is.

export type Rot = 0 | 1 | 2 | 3;
export type Vec3 = [number, number, number];

/** Axis-aligned direction a surface or fixture faces. */
export type Face = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

export type MaterialId =
  | 'plaster'
  | 'concrete'
  | 'oak'
  | 'walnut'
  | 'marble'
  | 'brick'
  | 'terrazzo'
  | 'metal';

export type PieceKind =
  | 'floor'
  | 'floor3'
  | 'floor4'
  | 'floorSmall'
  | 'ceiling'
  | 'ceiling3'
  | 'ceiling4'
  | 'wall'
  | 'wall3'
  | 'wall4'
  | 'wallHalf'
  | 'wallNarrow'
  | 'door'
  | 'door3'
  | 'door4'
  | 'window'
  | 'window3'
  | 'window4'
  | 'glass'
  | 'railing'
  | 'stairs'
  | 'stairs3'
  | 'stairs4'
  | 'ramp'
  | 'ramp3'
  | 'ramp4'
  | 'plinth'
  | 'bench'
  | 'column'
  | 'sofa'
  | 'vitrine'
  | 'desk'
  | 'plant'
  | 'hedge'
  | 'tree'
  | 'pine';

export interface Piece {
  id: string;
  kind: PieceKind;
  /** Anchor on the 1 m grid (metres). See catalog.ts for what the anchor means per kind. */
  x: number;
  y: number;
  z: number;
  rot: Rot;
  mat: MaterialId;
  /** Tint as #rrggbb. White keeps the material's natural colour. */
  color: string;
}

export type FrameStyle = 'none' | 'black' | 'white' | 'gilded' | 'oak' | 'walnut';

/** A work of art as found on Wikimedia, before it is hung. */
export interface ArtRecord {
  /** Wikidata item id, when the art came from Wikidata. */
  qid?: string;
  /** Commons file name without the "File:" prefix. */
  file: string;
  title: string;
  artist?: string;
  date?: string;
  license?: string;
  /** Smaller image for far viewing and lists. */
  thumb: string;
  /** Larger image for close viewing. */
  full: string;
  /** Page to credit and link to. */
  pageUrl: string;
  /** Real size in metres when known (from Wikidata), else null. */
  realW: number | null;
  realH: number | null;
  /** Pixel aspect ratio (width / height) of the image. */
  aspect: number;
}

export interface Painting extends ArtRecord {
  id: string;
  /** Centre of the painted surface, on the wall plane. */
  pos: Vec3;
  /** Direction the painting faces (horizontal faces only). */
  face: Face;
  /** Displayed size of the image area in metres. */
  w: number;
  h: number;
  frame: FrameStyle;
  /** A curator's note, shown on the label and in the tour. */
  note?: string;
  /** Place in the guided tour: 1, 2, 3… in order; 0 leaves it out; missing follows the hanging. */
  tour?: number;
}

export type FixtureKind = 'downlight' | 'panel' | 'pendant' | 'sconce' | 'picture' | 'strip';

export interface Fixture {
  id: string;
  kind: FixtureKind;
  /** Mount point on the surface. */
  pos: Vec3;
  /** Direction the fixture faces, away from the surface it is mounted on. */
  face: Face;
  /** For strips: the in-plane axis the strip runs along (0 = first, 1 = second tangent). */
  axis: 0 | 1;
  kelvin: number;
  /** Brightness multiplier, 0.1 to 3. */
  intensity: number;
  /** Pendant cord length in metres. */
  drop?: number;
  /** Picture light width in metres. */
  span?: number;
}

export type EnvId = 'meadow' | 'coast' | 'desert' | 'alpine' | 'smallCity' | 'bigCity';

/** Artistic rendering style for the building and landscape. Paintings are never stylised. */
export type LookId = 'realistic' | 'cinematic' | 'painterly' | 'model' | 'ink' | 'woodblock';

export interface GalleryDoc {
  format: 'whitebox-gallery';
  version: 1;
  name: string;
  environment: EnvId;
  /** Hour of the day, 0 to 24. */
  time: number;
  /** The curator's chosen look. Missing means realistic. */
  look?: LookId;
  pieces: Piece[];
  paintings: Painting[];
  fixtures: Fixture[];
  spawn?: { pos: Vec3; yaw: number; pitch: number };
}

export type ItemRef =
  | { type: 'piece'; id: string }
  | { type: 'painting'; id: string }
  | { type: 'fixture'; id: string };
