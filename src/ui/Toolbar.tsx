import { useEffect, useState } from 'react';
import { PIECES, PIECE_ORDER, type Category } from '../core/catalog';
import { FIXTURE_HINT, FIXTURE_LABEL } from '../core/placement';
import type { FixtureKind, FrameStyle, MaterialId, Rot } from '../core/types';
import { MATERIALS, MATERIAL_ORDER, SWATCHES } from '../render/materials';
import { useUI, type Tool } from '../state/ui';
import { HOTBAR, sameTool } from '../world/Build';
import { Icon } from './icons';
import { setSpawnHere } from './TopBar';

type Tab = Category | 'lights' | 'art' | 'edit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'structure', label: 'Structure' },
  { id: 'openings', label: 'Openings' },
  { id: 'levels', label: 'Levels' },
  { id: 'furniture', label: 'Furniture' },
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

function ToolButton({ tool, icon, label, title, badge }: { tool: Tool; icon: string; label: string; title?: string; badge?: string }) {
  const cur = useUI((s) => s.tool);
  const on = sameTool(cur, tool) && cur.t !== 'painting';
  const k = hotkey(tool);
  return (
    <button className={`tool ${on ? 'on' : ''}`} title={title ?? label} onClick={() => useUI.getState().setTool(tool)}>
      {k && <kbd>{k}</kbd>}
      {badge && <span className="size-badge">{badge}</span>}
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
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

  return (
    <div className="toolbar panel">
      <div className="tabs">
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
      <div className="tools" hidden={shown === 'art'}>
        {shown === 'lights' &&
          FIXTURES.map((k) => <ToolButton key={k} tool={{ t: 'fixture', kind: k }} icon={k} label={FIXTURE_LABEL[k]} title={FIXTURE_HINT[k]} />)}
        {shown === 'edit' && (
          <>
            <ToolButton tool={{ t: 'select' }} icon="select" label="Select" />
            <ToolButton tool={{ t: 'pick' }} icon="pick" label="Picker" title="Click anything to make it your tool, in its style (F)" />
            <ToolButton tool={{ t: 'erase' }} icon="erase" label="Erase" />
            <ToolButton tool={{ t: 'paint' }} icon="paint" label="Paint" />
            <span className="tools-spacer" />
            <button className="tool action" onClick={setSpawnHere} title="Visitors in walk mode will start here, looking where you are looking">
              <Icon name="spawn" />
              <span>Visitor start</span>
            </button>
          </>
        )}
        {shown !== 'lights' && shown !== 'edit' && shown !== 'art' &&
          PIECE_ORDER.filter((k) => PIECES[k].category === shown).map((k) => (
            <ToolButton key={k} tool={{ t: 'piece', kind: k }} icon={PIECES[k].icon ?? k} label={PIECES[k].label} title={PIECES[k].hint} badge={PIECES[k].badge} />
          ))}
      </div>
      {shown === active && tool.t === 'piece' && <PieceOptions kind={tool.kind} />}
      {shown === active && tool.t === 'fixture' && <FixtureOptions kind={tool.kind} />}
      {shown === 'art' && <ArtOptions />}
      {shown === 'edit' && shown === active && <EditOptions />}
    </div>
  );
}
