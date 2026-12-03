import { useFrame, useThree } from '@react-three/fiber';
import { snapTick } from '../audio/sfx';
import { motionOn } from './fx';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { PIECES, partsFor } from '../core/catalog';
import { GRID_SIZE, HALF, MAX_Y } from '../core/grid';
import {
  fixtureFromHit, paintingFromHit, paintingOverlaps, pieceFromHit, pieceRun, stackPieces, validatePieces,
  inVolume, paintingBox, type PieceOpts,
} from '../core/placement';
import type { Fixture, ItemRef, Painting, Piece, Rot, Vec3 } from '../core/types';
import { Input } from '../controls/input';
import { partMatrix, unitGeometry } from '../render/geometry';
import { useGallery } from '../state/gallery';
import { useStructure } from '../state/structure';
import { useUI, type Tool } from '../state/ui';
import { displaySize } from '../wiki/api';
import { FixtureMesh } from './Fixtures';
import { PaintingMesh } from './Paintings';
import { skyState } from './env/sun';
import { attachedTo, floorBelow, itemBounds, nearest, raycastScene, refOf } from './picking';

type Preview =
  | { k: 'pieces'; list: Piece[]; valid: boolean[] }
  | { k: 'painting'; p: Painting; valid: boolean }
  | { k: 'fixture'; f: Fixture }
  | null;

/** Tools cycled with the gamepad shoulder buttons and the number keys. */
export const HOTBAR: Tool[] = [
  { t: 'select' },
  { t: 'piece', kind: 'wall' },
  { t: 'piece', kind: 'floor' },
  { t: 'piece', kind: 'ceiling' },
  { t: 'piece', kind: 'door' },
  { t: 'piece', kind: 'window' },
  { t: 'piece', kind: 'stairs' },
  { t: 'fixture', kind: 'downlight' },
  { t: 'fixture', kind: 'strip' },
  { t: 'erase' },
];

export const sameTool = (a: Tool, b: Tool) =>
  a.t === b.t && (a.t !== 'piece' || a.kind === (b as typeof a).kind) && (a.t !== 'fixture' || a.kind === (b as typeof a).kind);

function pieceOpts(kind: Piece['kind']): PieceOpts {
  const ui = useUI.getState();
  return { kind, rot: ui.rot, level: ui.level, step: ui.step, stack: ui.stack, mat: ui.matByKind[kind], color: ui.colorByKind[kind] };
}

function previewKey(p: Preview): string {
  if (!p) return '';
  if (p.k === 'pieces') {
    const a = p.list[0], b = p.list[p.list.length - 1];
    return `p${p.list.length}:${a?.kind}${a?.x},${a?.y},${a?.z},${a?.rot},${a?.mat}${a?.color}|${b?.x},${b?.y},${b?.z},${b?.rot}|${p.valid.join('')}`;
  }
  if (p.k === 'painting') return `a${p.p.file}${p.p.pos.join(',')}${p.p.face}${p.p.w}${p.p.frame}${p.valid}`;
  return `f${p.f.kind}${p.f.pos.join(',')}${p.f.face}${p.f.axis}${p.f.kelvin}${p.f.intensity}`;
}

const sameRef = (a: ItemRef | null, b: ItemRef | null) => a?.id === b?.id && a?.type === b?.type;

export function BuildController() {
  const { camera, gl, pointer } = useThree();
  const [preview, setPreview] = useState<Preview>(null);
  const keyRef = useRef('');
  const drag = useRef<{ start: Piece; gA: [number, number] } | null>(null);
  const clicks = useRef({ down: false, up: false, middle: false, over: false });
  const lastHover = useRef<ItemRef | null>(null);
  const ray = useMemo(() => new THREE.Raycaster(), []);

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) clicks.current.down = true;
      if (e.button === 1) { e.preventDefault(); clicks.current.middle = true; }
    };
    const up = (e: PointerEvent) => { if (e.button === 0) clicks.current.up = true; };
    const enter = () => { clicks.current.over = true; };
    const leave = () => { clicks.current.over = false; };
    el.addEventListener('pointerdown', down);
    addEventListener('pointerup', up);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointermove', enter);
    return () => {
      el.removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointermove', enter);
    };
  }, [gl]);

  useFrame(() => {
    const ui = useUI.getState();
    const gallery = useGallery.getState();
    const c = clicks.current;
    const padAim = Input.device === 'gamepad';
    const pressDown = (c.down && !Input.dragLook) || Input.b.place.pressed;
    const pressUp = c.up || Input.b.place.released;
    const middle = c.middle;
    c.down = c.up = c.middle = false;
    const blocked = ui.panel === 'slots' || ui.panel === 'help' || ui.panel === 'credits';

    // --- shortcuts
    if (!blocked && !Input.typing) {
      if (Input.b.rotate.pressed) ui.set({ rot: ((ui.rot + 1) % 4) as Rot });
      if (Input.b.levelUp.pressed) ui.set({ level: Math.min(MAX_Y - 2, ui.level + 1) });
      if (Input.b.levelDown.pressed) ui.set({ level: Math.max(0, ui.level - 1) });
      if (Input.wheel && Input.shift) ui.set({ level: Math.max(0, Math.min(MAX_Y - 2, ui.level - Input.wheel)) });
      if (Input.b.grid.pressed) ui.set({ step: ui.step === 2 ? 1 : 2 });
      if (Input.b.undo.pressed) gallery.undo();
      if (Input.b.toolNext.pressed || Input.b.toolPrev.pressed) {
        const i = HOTBAR.findIndex((t) => sameTool(t, ui.tool));
        const n = HOTBAR.length;
        const next = HOTBAR[((i < 0 ? 0 : i) + (Input.b.toolNext.pressed ? 1 : n - 1)) % n];
        ui.setTool(next);
      }
      if (Input.b.escape.pressed) {
        if (drag.current) drag.current = null;
        else if (ui.selection) ui.set({ selection: null });
        else if (ui.tool.t !== 'select') ui.setTool({ t: 'select' });
      }
    }

    // --- aim
    const showCursor = (padAim || c.over) && !blocked;
    if (!showCursor) {
      if (keyRef.current) { keyRef.current = ''; setPreview(null); }
      if (lastHover.current) { lastHover.current = null; ui.set({ hover: null }); }
      return;
    }
    ray.setFromCamera(padAim ? new THREE.Vector2(0, 0) : pointer, camera);
    const o: Vec3 = [ray.ray.origin.x, ray.ray.origin.y, ray.ray.origin.z];
    const d: Vec3 = [ray.ray.direction.x, ray.ray.direction.y, ray.ray.direction.z];
    const hits = raycastScene(o, d, ui.level);
    const tool = ui.tool;
    const any = nearest(hits.part, hits.painting, hits.fixture);

    // Hover highlight for select / erase / paint.
    const hoverRef = tool.t === 'select' || tool.t === 'erase' || tool.t === 'pick' ? refOf(any) : tool.t === 'paint' ? refOf(hits.part) : null;
    if (!sameRef(hoverRef, lastHover.current)) {
      lastHover.current = hoverRef;
      ui.set({ hover: hoverRef });
    }

    // Erase / pick shortcuts work with every tool.
    if (!Input.typing && !blocked) {
      if (Input.b.erase.pressed) {
        const target = refOf(any) ?? ui.selection;
        if (target) eraseItems([target]);
      }
      if (Input.b.pick.pressed || middle) pickTool(refOf(any));
    }

    let next: Preview = null;
    if (tool.t === 'piece') {
      const base = nearest(hits.part, hits.plane);
      if (base) {
        const opts = pieceOpts(tool.kind);
        const hitPiece = base.pieceId ? useStructure.getState().byId.get(base.pieceId) : undefined;
        const cur = pieceFromHit(base, opts, hitPiece);
        const grid = (pt: Vec3): [number, number] => [Math.round(pt[0] / opts.step) * opts.step, Math.round(pt[2] / opts.step) * opts.step];
        if (pressDown && !drag.current) drag.current = { start: cur, gA: grid(base.point) };
        let list: Piece[];
        if (drag.current) {
          const gB = grid(base.point);
          const def = PIECES[tool.kind];
          const run = pieceRun(drag.current.start, { ...cur, y: drag.current.start.y }, opts, Input.shift && def.placement === 'edge', drag.current.gA, gB);
          list = stackPieces(run, opts.stack);
        } else list = stackPieces([cur], opts.stack);
        if (!list.length) list = [cur];
        next = { k: 'pieces', list, valid: validatePieces(list, gallery.doc.pieces) };
      }
      if (pressUp && drag.current) {
        const pv = next as Preview;
        if (pv?.k === 'pieces') {
          const ok = pv.list.filter((_, i) => pv.valid[i]);
          if (ok.length) gallery.addPieces(ok);
          else ui.toast('Something is in the way there.', 'error');
        }
        drag.current = null;
      }
    } else {
      if (drag.current && pressUp) drag.current = null;
      if (tool.t === 'painting') {
        const surface = nearest(hits.part, hits.painting);
        if (surface && surface.kind === 'part') {
          const size = displaySize(tool.art, ui.artScale);
          const p = paintingFromHit(surface, { art: tool.art, w: size.w, h: size.h, frame: ui.frame, eyeLine: ui.eyeLine, floorBelow });
          if (p) {
            const valid = inVolume(p.pos) && !paintingOverlaps(p, gallery.doc.paintings);
            next = { k: 'painting', p, valid };
            if (pressDown) {
              if (valid) {
                const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
                gallery.addPainting({ ...p, id });
                ui.rememberArt(tool.art);
                ui.set({ tool: { t: 'select' }, selection: { type: 'painting', id } });
              } else ui.toast('That spot overlaps another painting.', 'error');
            }
          }
        }
      } else if (tool.t === 'fixture') {
        const target = nearest(hits.part, hits.painting, hits.fixture);
        if (target && target.kind !== 'fixture') {
          const f = fixtureFromHit(target, { kind: tool.kind, kelvin: ui.kelvin, intensity: ui.intensity, step: ui.step, paintings: gallery.doc.paintings });
          if (f && inVolume(f.pos)) {
            next = { k: 'fixture', f };
            if (pressDown) gallery.addFixture({ ...f, id: '' });
          }
        }
      } else if (tool.t === 'select') {
        if (pressDown) ui.set({ selection: refOf(any) });
      } else if (tool.t === 'erase') {
        if (pressDown && hoverRef) eraseItems([hoverRef]);
      } else if (tool.t === 'pick') {
        // Picker: the tool becomes whatever was clicked, in its style.
        if (pressDown && hoverRef) pickTool(hoverRef);
      } else if (tool.t === 'paint') {
        if (pressDown && hoverRef?.type === 'piece') {
          gallery.updatePieces([hoverRef.id], { mat: ui.paintMat, color: ui.paintColor });
        }
      }
    }

    const key = previewKey(next);
    if (key !== keyRef.current) {
      keyRef.current = key;
      setPreview(next);
    }
  });

  return (
    <>
      <Ghost preview={preview} />
      <Highlights />
      <BuildGrid />
    </>
  );
}

/** Remove items; removing structure also removes art and lights mounted on it. */
export function eraseItems(refs: ItemRef[]) {
  const pieceIds = new Set(refs.filter((r) => r.type === 'piece').map((r) => r.id));
  const extra = pieceIds.size ? attachedTo(pieceIds) : [];
  useGallery.getState().remove([...refs, ...extra]);
  const ui = useUI.getState();
  if (ui.selection && refs.some((r) => r.id === ui.selection!.id)) ui.set({ selection: null });
}

/** Eyedropper: make the tool match the item under the cursor. */
export function pickTool(ref: ItemRef | null) {
  if (!ref) return;
  const ui = useUI.getState();
  const doc = useGallery.getState().doc;
  if (ref.type === 'piece') {
    const p = doc.pieces.find((x) => x.id === ref.id);
    if (!p) return;
    ui.setPieceStyle(p.kind, p.mat, p.color);
    ui.set({ tool: { t: 'piece', kind: p.kind }, rot: p.rot });
  } else if (ref.type === 'painting') {
    const p = doc.paintings.find((x) => x.id === ref.id);
    if (!p) return;
    const { id: _id, pos: _pos, face: _face, w: _w, h: _h, frame, ...art } = p;
    const base = displaySize(art, 1);
    ui.set({ tool: { t: 'painting', art }, frame, artScale: Math.round((p.w / base.w) * 100) / 100 });
  } else {
    const f = doc.fixtures.find((x) => x.id === ref.id);
    if (!f) return;
    ui.set({ tool: { t: 'fixture', kind: f.kind }, kelvin: f.kelvin, intensity: f.intensity });
  }
}

// ---------------------------------------------------------------------------

const ghostOk = new THREE.MeshBasicMaterial({ color: '#7fe3a0', transparent: true, opacity: 0.42, depthWrite: false });
const ghostBad = new THREE.MeshBasicMaterial({ color: '#ff6b5e', transparent: true, opacity: 0.45, depthWrite: false });
const _m = new THREE.Matrix4();

function GhostParts({ pieces, mat }: { pieces: Piece[]; mat: THREE.Material }) {
  const groups = useMemo(() => {
    const parts = pieces.flatMap((p) => partsFor(p));
    const map = new Map<string, typeof parts>();
    for (const p of parts) {
      const list = map.get(p.shape) ?? [];
      list.push(p);
      map.set(p.shape, list);
    }
    return [...map.entries()];
  }, [pieces]);
  return (
    <>
      {groups.map(([shape, parts]) => (
        <instancedMesh
          key={shape + parts.length}
          args={[unitGeometry(shape as 'box'), mat, parts.length]}
          // Shared geometry and ghost materials: keep them alive when the ghost changes.
          dispose={null}
          ref={(m) => {
            if (!m) return;
            parts.forEach((p, i) => m.setMatrixAt(i, partMatrix(p, _m)));
            m.instanceMatrix.needsUpdate = true;
            m.computeBoundingSphere();
          }}
          renderOrder={5}
        />
      ))}
    </>
  );
}

function Ghost({ preview }: { preview: Preview }) {
  // The ghost breathes gently, and brightens for a moment each time it snaps
  // to a new spot, so the grid feels like it clicks into place.
  const key = preview ? previewKey(preview) : '';
  const lastKey = useRef('');
  const flash = useRef(0);
  if (key !== lastKey.current) {
    if (lastKey.current && key) { if (motionOn()) flash.current = 1; snapTick(); }
    lastKey.current = key;
  }
  useFrame((state, dt) => {
    flash.current *= Math.exp(-dt * 11);
    const pulse = motionOn() ? 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 4.2) : 0.5;
    ghostOk.opacity = 0.3 + 0.12 * pulse + 0.3 * flash.current;
    ghostBad.opacity = 0.34 + 0.1 * pulse + 0.2 * flash.current;
  });
  if (!preview) return null;
  if (preview.k === 'pieces') {
    const ok = preview.list.filter((_, i) => preview.valid[i]);
    const bad = preview.list.filter((_, i) => !preview.valid[i]);
    return (
      <>
        {ok.length > 0 && <GhostParts pieces={ok} mat={ghostOk} />}
        {bad.length > 0 && <GhostParts pieces={bad} mat={ghostBad} />}
      </>
    );
  }
  if (preview.k === 'painting') {
    return (
      <>
        <PaintingMesh p={preview.p} />
        {!preview.valid && <BoxLines box={paintingBox(preview.p)} color="#ff6b5e" />}
      </>
    );
  }
  return <FixtureMesh f={preview.f} />;
}

// ---------------------------------------------------------------------------

const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const boxFill = new THREE.BoxGeometry(1, 1, 1);

function BoxLines({ box, color }: { box: [Vec3, Vec3] | null; color: string }) {
  if (!box) return null;
  const [a, b] = box;
  const pad = 0.02;
  const pos: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const scale: [number, number, number] = [b[0] - a[0] + pad, b[1] - a[1] + pad, b[2] - a[2] + pad];
  return (
    <group position={pos}>
      <lineSegments geometry={boxEdges} scale={scale} renderOrder={10}>
        <lineBasicMaterial color={color} depthTest={false} transparent opacity={0.95} />
      </lineSegments>
      {/* A faint tinted fill makes the highlight readable on high-DPI screens. */}
      <mesh geometry={boxFill} scale={scale} renderOrder={9}>
        <meshBasicMaterial color={color} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Highlights() {
  const hover = useUI((s) => s.hover);
  const selection = useUI((s) => s.selection);
  const tool = useUI((s) => s.tool.t);
  // Re-read bounds when the gallery changes.
  const rev = useGallery((s) => s.revision);
  const hoverBox = useMemo(() => (hover ? itemBounds(hover) : null), [hover, rev]);
  const selBox = useMemo(() => (selection ? itemBounds(selection) : null), [selection, rev]);
  return (
    <>
      {selBox && <BoxLines box={selBox} color="#ffd166" />}
      {hoverBox && !sameRef(hover, selection) && (
        <BoxLines box={hoverBox} color={tool === 'erase' ? '#ff6b5e' : tool === 'paint' ? '#7fd1ff' : tool === 'pick' ? '#c9a7ff' : '#ffffff'} />
      )}
    </>
  );
}

/** Grid at the current build level, plus the outline of the 120 m build volume. */
function BuildGrid() {
  const level = useUI((s) => s.level);
  const step = useUI((s) => s.step);
  const grid = useMemo(() => {
    const g = new THREE.Group();
    const minor = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, '#ffffff', '#ffffff');
    (minor.material as THREE.LineBasicMaterial).transparent = true;
    (minor.material as THREE.LineBasicMaterial).opacity = 0.07;
    (minor.material as THREE.LineBasicMaterial).depthWrite = false;
    const major = new THREE.GridHelper(GRID_SIZE, GRID_SIZE / 2, '#ffffff', '#ffffff');
    (major.material as THREE.LineBasicMaterial).transparent = true;
    (major.material as THREE.LineBasicMaterial).opacity = 0.16;
    (major.material as THREE.LineBasicMaterial).depthWrite = false;
    minor.name = 'minor';
    g.add(minor, major);
    return g;
  }, []);
  const volume = useMemo(() => {
    const e = new THREE.EdgesGeometry(new THREE.BoxGeometry(GRID_SIZE, MAX_Y, GRID_SIZE));
    const l = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, depthWrite: false }));
    l.position.set(0, MAX_Y / 2, 0);
    return l;
  }, []);
  useEffect(() => {
    const minor = grid.getObjectByName('minor');
    if (minor) minor.visible = step === 1;
  }, [grid, step]);
  // Fade the guides at night so they do not glare against a dark landscape.
  useFrame(() => {
    const k = 0.15 + 0.85 * skyState.day;
    grid.children.forEach((c, i) => {
      ((c as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity = (i === 0 ? 0.045 : 0.1) * k;
    });
    (volume.material as THREE.LineBasicMaterial).opacity = 0.12 * k;
  });
  return (
    <>
      <primitive object={grid} position={[0, level + 0.012, 0]} />
      <primitive object={volume} />
      <mesh position={[0, level + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={level > 0}>
        <planeGeometry args={[HALF * 2, HALF * 2]} />
        <meshBasicMaterial color="#9cc8ff" transparent opacity={0.05} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}
