import { create } from 'zustand';
import { PIECES } from '../core/catalog';
import type { ArtRecord, FixtureKind, FrameStyle, ItemRef, LookId, MaterialId, PieceKind, Rot } from '../core/types';

export type Tool =
  | { t: 'select' }
  | { t: 'erase' }
  | { t: 'paint' }
  | { t: 'pick' }
  | { t: 'piece'; kind: PieceKind }
  | { t: 'fixture'; kind: FixtureKind }
  | { t: 'painting'; art: ArtRecord };

export type Mode = 'build' | 'walk';
export type Quality = 'low' | 'medium' | 'high';
export type PhotoFrame = 'free' | '16:9' | '4:5' | '1:1' | 'postcard';
export type Panel = 'none' | 'art' | 'slots' | 'help' | 'credits';
export type Device = 'keyboard' | 'mouse' | 'gamepad' | 'touch';

const IS_TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

function loadPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem('whitebox:' + key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function savePref(key: string, value: unknown) {
  try {
    localStorage.setItem('whitebox:' + key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

const defaultMats = Object.fromEntries(Object.values(PIECES).map((d) => [d.kind, d.defaultMat])) as Record<PieceKind, MaterialId>;
const defaultColors = Object.fromEntries(Object.values(PIECES).map((d) => [d.kind, d.defaultColor])) as Record<PieceKind, string>;

interface Toast { id: number; text: string; tone: 'info' | 'error' }

interface UIState {
  mode: Mode;
  /** Touch devices get a viewing-only experience. */
  viewOnly: boolean;
  device: Device;
  tool: Tool;
  rot: Rot;
  level: number;
  step: 1 | 2;
  stack: number;
  matByKind: Record<PieceKind, MaterialId>;
  colorByKind: Record<PieceKind, string>;
  frame: FrameStyle;
  eyeLine: boolean;
  /** Size multiplier applied to true-size paintings when hanging them. */
  artScale: number;
  kelvin: number;
  intensity: number;
  paintMat: MaterialId;
  paintColor: string;
  selection: ItemRef | null;
  /** Item under the cursor (build mode). */
  hover: ItemRef | null;
  panel: Panel;
  quality: Quality;
  /** Photo mode: the interface hides behind a framing overlay and a camera panel. */
  photo: boolean;
  /** The guided tour: the stop on screen and whether it moves on by itself. */
  tour: { i: number; playing: boolean } | null;
  /** Where each gallery's tour was left (gallery slot → painting id), to resume it there. */
  tourStops: Record<string, string>;
  /** A soft murmur of other visitors indoors while walking. */
  murmur: boolean;
  photoFrame: PhotoFrame;
  /** Focal length, in millimetres on a full-frame camera. */
  photoMm: number;
  /** Depth of field strength, 0 (all sharp) to 1. */
  photoAperture: number;
  /** Distance in focus (view depth, metres), or null until the player clicks to focus. */
  photoFocus: number | null;
  photoGrid: boolean;
  /** The last picture taken, waiting to be saved or shared. */
  photoShot: { url: string; blob: Blob; name: string } | null;
  /** Sound level 0..1, and whether sound is off. */
  volume: number;
  muted: boolean;
  /** This viewer's own look, overriding the gallery's; null follows the gallery. */
  lookOverride: LookId | null;
  timeFlow: number;
  recentArt: ArtRecord[];
  toasts: Toast[];
  pointerLocked: boolean;
  /** A new version of the app is waiting (PWA). */
  updateReady: boolean;
  /** The browser offered to install the app. */
  installable: boolean;
  /** Which tab the Galleries dialog shows. */
  galleriesTab: 'mine' | 'presets';
  /** The walk-mode "click to look around" hint was dismissed by a click. */
  walkHintDismissed: boolean;
  /** Shaders are being compiled; the scene is not drawn yet. */
  preparing: boolean;
  /** Label of the painting the visitor is looking at in walk mode. */
  plaque: string | null;
  setMode(m: Mode): void;
  setTool(t: Tool): void;
  set(p: Partial<UIState>): void;
  setPieceStyle(kind: PieceKind, mat?: MaterialId, color?: string): void;
  rememberArt(a: ArtRecord): void;
  toast(text: string, tone?: 'info' | 'error'): void;
}

let toastId = 0;

export const useUI = create<UIState>((set, get) => ({
  mode: IS_TOUCH ? 'walk' : 'build',
  viewOnly: IS_TOUCH,
  device: IS_TOUCH ? 'touch' : 'mouse',
  tool: { t: 'select' },
  rot: 0,
  level: 0,
  step: 2,
  stack: 1,
  matByKind: { ...defaultMats, ...loadPref<Partial<Record<PieceKind, MaterialId>>>('mats', {}) },
  colorByKind: { ...defaultColors, ...loadPref<Partial<Record<PieceKind, string>>>('colors', {}) },
  frame: loadPref<FrameStyle>('frame', 'black'),
  eyeLine: true,
  artScale: 1,
  kelvin: 3000,
  intensity: 1,
  paintMat: 'plaster',
  paintColor: '#ffffff',
  selection: null,
  hover: null,
  panel: 'none',
  quality: loadPref<Quality>('quality', IS_TOUCH ? 'low' : 'high'),
  lookOverride: loadPref<LookId | null>('lookOverride', null),
  photo: false,
  tour: null,
  tourStops: {},
  murmur: loadPref<boolean>('murmur', false),
  photoFrame: loadPref<PhotoFrame>('photoFrame', '16:9'),
  photoMm: 35,
  photoAperture: 0.5,
  photoFocus: null,
  photoGrid: false,
  photoShot: null,
  volume: loadPref<number>('volume', 0.7),
  muted: loadPref<boolean>('muted', false),
  timeFlow: 0,
  recentArt: loadPref<ArtRecord[]>('recentArt', []),
  toasts: [],
  pointerLocked: false,
  preparing: true,
  // The walk hint shows the first time only; after that it stays dismissed.
  walkHintDismissed: loadPref<boolean>('walkHintSeen', false),
  galleriesTab: 'mine',
  updateReady: false,
  installable: false,
  plaque: null,
  setMode(mode) {
    // Leaving walk mode counts as having seen the hint.
    const seen = get().walkHintDismissed || get().mode === 'walk';
    if (seen) savePref('walkHintSeen', true);
    set({ mode, selection: null, plaque: null, walkHintDismissed: seen, tour: null });
  },
  setTool(tool) {
    set({ tool });
  },
  set(p) {
    set(p);
    if (p.quality) savePref('quality', p.quality);
    if (p.walkHintDismissed) savePref('walkHintSeen', true);
    if (p.lookOverride !== undefined) savePref('lookOverride', p.lookOverride);
    if (p.photoFrame) savePref('photoFrame', p.photoFrame);
    if (p.murmur !== undefined) savePref('murmur', p.murmur);
    if (p.volume !== undefined) savePref('volume', p.volume);
    if (p.muted !== undefined) savePref('muted', p.muted);
    if (p.frame) savePref('frame', p.frame);
  },
  setPieceStyle(kind, mat, color) {
    const s = get();
    const matByKind = mat ? { ...s.matByKind, [kind]: mat } : s.matByKind;
    const colorByKind = color ? { ...s.colorByKind, [kind]: color } : s.colorByKind;
    set({ matByKind, colorByKind });
    savePref('mats', matByKind);
    savePref('colors', colorByKind);
  },
  rememberArt(a) {
    const list = [a, ...get().recentArt.filter((r) => r.file !== a.file)].slice(0, 40);
    set({ recentArt: list });
    savePref('recentArt', list);
  },
  toast(text, tone = 'info') {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, text, tone }].slice(-4) });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), tone === 'error' ? 6000 : 3200);
  },
}));
