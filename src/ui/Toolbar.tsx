import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { PIECES, PIECE_ORDER, type Category } from '../core/catalog';
import { FIXTURE_HINT, FIXTURE_LABEL } from '../core/placement';
import type { FixtureKind, FrameStyle, MaterialId, Rot } from '../core/types';
import { MATERIALS, MATERIAL_ORDER, SWATCHES } from '../render/materials';
import { useUI, type Tool } from '../state/ui';
import { HOTBAR, sameTool } from '../world/Build';
import { Icon } from './icons';
import { setSpawnHere } from './TopBar';
import { onThumbs, pieceThumb, renderThumbs } from '../render/thumbs';
import type { PieceKind } from '../core/types';

type Tab = Category | 'lights' | 'art' | 'edit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'structure', label: 'Structure' },
  { id: 'openings', label: 'Openings' },
  { id: 'levels', label: 'Levels' },
  { id: 'furniture', label: 'Furniture' },
  { id: 'plants', label: 'Plants' },
  { id: 'lights', label: 'Lights' },
  { id: 'art', label: 'Art' },
];
const FIXTURES: FixtureKind[] = ['downlight', 'panel', 'strip', 'pendant', 'sconce', 'picture'];
export const FRAMES: { id: FrameStyle; label: string }[] = [
  { id: 'none', label: 'No frame' },
  { id: 'black', label: 'Thin black' },
  { id: 'white', label: 'Thin white' },
  { id: 'oak', label: 'Oak' },
  { id: 'walnut', label: 'Walnut' },
  { id: 'gilded', label: 'Gilded' },
];
const ROT_LABEL = ['0°', '90°', '180°', '270°'];

function tabOf(t: Tool): Tab {
  if (t.t === 'piece') return PIECES[t.kind].category;
  if (t.t === 'fixture') return 'lights';
  if (t.t === 'painting') return 'art';
  return 'edit';
}

function hotkey(t: Tool) {
  const i = HOTBAR.findIndex((h) => sameTool(h, t));
  return i < 0 ? null : String((i + 1) % 10);
}

type Peek = { kind: PieceKind; x: number } | null;

function ToolButton({ tool, icon, label, title, badge, i = 0, thumb, onPeek }: {
  tool: Tool; icon: string; label: string; title?: string; badge?: string; i?: number; thumb?: string;
  onPeek?: (el: HTMLElement | null) => void;
}) {
  const cur = useUI((s) => s.tool);
  const on = sameTool(cur, tool) && cur.t !== 'painting';
  const k = hotkey(tool);
  return (
    <button
      className={`tool ${on ? 'on' : ''} ${thumb ? 'has-thumb' : ''}`}
      title={onPeek ? undefined : title ?? label}
      aria-label={title ? `${label}: ${title}` : label}
      style={{ '--i': i } as CSSProperties}
      onClick={() => useUI.getState().setTool(tool)}
      onPointerEnter={onPeek ? (e) => onPeek(e.currentTarget) : undefined}
      onPointerLeave={onPeek ? () => onPeek(null) : undefined}
      onFocus={onPeek ? (e) => onPeek(e.currentTarget) : undefined}
      onBlur={onPeek ? () => onPeek(null) : undefined}
    >
      {k && <kbd>{k}</kbd>}
      {badge && <span className="size-badge">{badge}</span>}
      {thumb ? <img className="thumb" src={thumb} alt="" draggable={false} /> : <Icon name={icon} />}
      <span>{label}</span>
    </button>
  );
}

/** Re-render when piece thumbnails arrive; start rendering them once the scene is ready. */
function useThumbs() {
  const preparing = useUI((s) => s.preparing);
  const [, bump] = useState(0);
  useEffect(() => onThumbs(() => bump((n) => n + 1)), []);
  useEffect(() => { if (!preparing) renderThumbs(); }, [preparing]);
}

export function MaterialPicker({ mat, color, onChange }: { mat: MaterialId; color: string; onChange: (m?: MaterialId, c?: string) => void }) {
  return (
    <>
      <div className="mats">
        {MATERIAL_ORDER.map((m) => (
          <button key={m} className={`mat ${m === mat ? 'on' : ''}`} onClick={() => onChange(m, undefined)}>{MATERIALS[m].label}</button>
        ))}
      </div>
      <div className="swatches">
        {SWATCHES.map((c) => (
          <button key={c} className={`swatch ${c === color ? 'on' : ''}`} style={{ background: c }} title={c} onClick={() => onChange(undefined, c)} />
        ))}
        <input className="color-input" type="color" value={color} title="Custom colour" onChange={(e) => onChange(undefined, e.target.value)} />
      </div>
    </>
  );
}

function PieceOptions({ kind }: { kind: keyof typeof PIECES }) {
  const def = PIECES[kind];
  const ui = useUI();
  const [showMat, setShowMat] = useState(false);
  return (
    <div className="options">
      <span className="chip" title={def.hint}>{def.hint}</span>
      <button className="btn mini" onClick={() => ui.set({ rot: ((ui.rot + 1) % 4) as Rot })} title="Rotate (R)">
        Rotate <kbd>R</kbd> <span className="muted">{def.placement === 'edge' ? (ui.rot % 2 ? 'along Z' : 'along X') : ROT_LABEL[ui.rot]}</span>
      </button>
      <label title="Snap to a 1 m or 2 m grid (G)">
        Grid
        <span className="seg">
          <button className={ui.step === 1 ? 'on' : ''} onClick={() => ui.set({ step: 1 })}>1 m</button>
          <button className={ui.step === 2 ? 'on' : ''} onClick={() => ui.set({ step: 2 })}>2 m</button>
        </span>
      </label>
      {def.stackable && (
        <label title="Place several on top of each other">
          Stack
          <span className="seg">
            {[1, 2, 3].map((n) => (
              <button key={n} className={ui.stack === n ? 'on' : ''} onClick={() => ui.set({ stack: n })}>{n}×</button>
            ))}
          </span>
        </label>
      )}
      <label title="Height of the build plane (PgUp / PgDn, or Shift + wheel)">
        Level
        <button className="btn mini" onClick={() => ui.set({ level: Math.max(0, ui.level - 1) })}>−</button>
        <span className="chip">{ui.level} m</span>
        <button className="btn mini" onClick={() => ui.set({ level: Math.min(118, ui.level + 1) })}>+</button>
      </label>
      <button className="btn mini" onClick={() => setShowMat(!showMat)}>
        <span className="swatch" style={{ background: ui.colorByKind[kind], width: 14, height: 14 }} />
        {MATERIALS[ui.matByKind[kind]].label}
      </button>
      {showMat && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
          <MaterialPicker mat={ui.matByKind[kind]} color={ui.colorByKind[kind]} onChange={(m, c) => ui.setPieceStyle(kind, m, c)} />
        </div>
      )}
      <span className="muted small hide-narrow">
        {def.placement === 'edge' ? 'Drag to draw a wall run · Shift-drag for a whole room' : 'Drag to fill an area'}
      </span>
    </div>
  );
}

function FixtureOptions({ kind }: { kind: FixtureKind }) {
  const ui = useUI();
  return (
    <div className="options">
      <span className="chip">{FIXTURE_HINT[kind]}</span>
      <label title="Colour temperature">
        <span className="kelvin-bar" />
        <input type="range" min={2200} max={6500} step={100} value={ui.kelvin} onChange={(e) => ui.set({ kelvin: +e.target.value })} />
        <span className="chip">{ui.kelvin} K</span>
      </label>
      <label>
        Brightness
        <input type="range" min={0.1} max={3} step={0.05} value={ui.intensity} onChange={(e) => ui.set({ intensity: +e.target.value })} />
        <span className="chip">{Math.round(ui.intensity * 100)}%</span>
      </label>
    </div>
  );
}

function ArtOptions() {
  const ui = useUI();
  const tool = ui.tool;
  return (
    <div className="options">
      {tool.t === 'painting' ? (
        <span className="chip" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Hanging: {tool.art.title}
        </span>
      ) : (
        <span className="muted">Pick a work in the art browser, then click a wall.</span>
      )}
      <button className="btn mini primary" onClick={() => ui.set({ panel: ui.panel === 'art' ? 'none' : 'art' })}>
        <Icon name="image" /> Browse art <kbd>P</kbd>
      </button>
      <label>
        Frame
        <select className="sel" value={ui.frame} onChange={(e) => ui.set({ frame: e.target.value as FrameStyle })}>
          {FRAMES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <label title="Hang centres on a 1.5 m line above the floor">
        <input type="checkbox" checked={ui.eyeLine} onChange={(e) => ui.set({ eyeLine: e.target.checked })} /> Eye-level line
      </label>
      <label title="1× is the real size from Wikidata">
        Size
        <input type="range" min={0.25} max={3} step={0.05} value={ui.artScale} onChange={(e) => ui.set({ artScale: +e.target.value })} />
        <span className="chip">{ui.artScale.toFixed(2)}×</span>
      </label>
    </div>
  );
}

function EditOptions() {
  const ui = useUI();
  if (ui.tool.t === 'paint') {
    return (
      <div className="options" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <span className="muted">Click pieces to repaint them.</span>
        <MaterialPicker mat={ui.paintMat} color={ui.paintColor} onChange={(m, c) => ui.set({ ...(m ? { paintMat: m } : {}), ...(c ? { paintColor: c } : {}) })} />
      </div>
    );
  }
  return (
    <div className="options">
      <span className="muted">
        {ui.tool.t === 'pick'
          ? 'Click a piece, light or painting: your tool becomes that item, with the same material, colour, light or frame.'
          : ui.tool.t === 'erase'
          ? 'Click anything to remove it. Removing a wall also removes the art and lights on it.'
          : 'Click to select and edit. F copies the item under the cursor into your tool, Delete removes it.'}
      </span>
    </div>
  );
}

export function Toolbar() {
  const tool = useUI((s) => s.tool);
  const [tab, setTab] = useState<Tab>(tabOf(tool));
  const active = tabOf(tool);
  const shown = tab;
  useEffect(() => setTab(tabOf(tool)), [tool]);
  useThumbs();

  // A pill slides under the current tab. It is re-measured whenever the row
  // changes size (the toolbar grows with its tools, tabs wrap on narrow
  // screens, the web font arrives), not only when the tab changes.
  const tabsRef = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const row = tabsRef.current;
    if (!row) return;
    const measure = () => {
      const el = row.querySelector<HTMLButtonElement>('button.on');
      if (!el) return;
      const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      setInk((cur) => (cur && cur.x === next.x && cur.y === next.y && cur.w === next.w && cur.h === next.h ? cur : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    row.querySelectorAll('button').forEach((b) => ro.observe(b));
    let live = true;
    void document.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; ro.disconnect(); };
  }, [shown, active]);

  // Hovering a piece shows a larger picture of it above the toolbar.
  const barRef = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState<Peek>(null);
  const timer = useRef<number | undefined>(undefined);
  const peekAt = (kind: PieceKind) => (el: HTMLElement | null) => {
    clearTimeout(timer.current);
    if (!el) { timer.current = window.setTimeout(() => setPeek(null), 60); return; }
    const bar = barRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const show = () => setPeek({ kind, x: r.left + r.width / 2 - (bar?.left ?? 0) });
    if (peek) show();
    else timer.current = window.setTimeout(show, 320);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setPeek(null), [shown, tool]);
  const peekDef = peek ? PIECES[peek.kind] : null;
  const peekKey = peek ? hotkey({ t: 'piece', kind: peek.kind }) : null;

  return (
    <div className="toolbar panel" ref={barRef}>
      {peek && peekDef && (
        <div className="tool-peek panel" style={{ left: peek.x }} aria-hidden="true">
          {pieceThumb(peek.kind) && <img src={pieceThumb(peek.kind)} alt="" />}
          <div className="peek-head">
            <b>{peekDef.label}</b>
            {peekDef.badge && <span className="size-badge">{peekDef.badge}</span>}
            {peekKey && <kbd>{peekKey}</kbd>}
          </div>
          <p>{peekDef.hint}</p>
        </div>
      )}
      <div className="tabs" ref={tabsRef}>
        {ink && <span className="tab-ink" style={{ transform: `translate(${ink.x}px, ${ink.y}px)`, width: ink.w, height: ink.h }} />}
        {TABS.map((t) => (
          <button
            key={t.id}
            className={shown === t.id ? 'on' : ''}
            onClick={() => {
              setTab(t.id);
              if (t.id === 'art') useUI.getState().set({ panel: 'art' });
            }}
          >
            {t.label}
            {active === t.id && shown !== t.id ? ' •' : ''}
          </button>
        ))}
      </div>
      <div className="tools" hidden={shown === 'art'} key={shown}>
        {shown === 'lights' &&
          FIXTURES.map((k, i) => <ToolButton key={k} i={i} tool={{ t: 'fixture', kind: k }} icon={k} label={FIXTURE_LABEL[k]} title={FIXTURE_HINT[k]} />)}
        {shown === 'edit' && (
          <>
            <ToolButton i={0} tool={{ t: 'select' }} icon="select" label="Select" />
            <ToolButton i={1} tool={{ t: 'pick' }} icon="pick" label="Picker" title="Click anything to make it your tool, in its style (F)" />
            <ToolButton i={2} tool={{ t: 'erase' }} icon="erase" label="Erase" />
            <ToolButton i={3} tool={{ t: 'paint' }} icon="paint" label="Paint" />
            <span className="tools-spacer" />
            <button className="tool action" onClick={setSpawnHere} title="Visitors in walk mode will start here, looking where you are looking">
              <Icon name="spawn" />
              <span>Visitor start</span>
            </button>
          </>
        )}
        {shown !== 'lights' && shown !== 'edit' && shown !== 'art' &&
          PIECE_ORDER.filter((k) => PIECES[k].category === shown).map((k, i) => (
            <ToolButton
              key={k} i={i} tool={{ t: 'piece', kind: k }} icon={PIECES[k].icon ?? k} label={PIECES[k].label} title={PIECES[k].hint}
              badge={PIECES[k].badge} thumb={pieceThumb(k)} onPeek={peekAt(k)}
            />
          ))}
      </div>
      {shown === active && tool.t === 'piece' && <PieceOptions kind={tool.kind} />}
      {shown === active && tool.t === 'fixture' && <FixtureOptions kind={tool.kind} />}
      {shown === 'art' && <ArtOptions />}
      {shown === 'edit' && shown === active && <EditOptions />}
    </div>
  );
}
