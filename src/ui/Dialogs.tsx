import { useEffect, useState, type ReactNode } from 'react';
import { newId } from '../core/grid';
import { emptyDoc } from '../core/serialize';
import { starterGallery } from '../core/starter';
import { deleteSlot, listSlots, loadSlot, type SlotInfo } from '../core/storage';
import { useGallery } from '../state/gallery';
import { openDoc, saveNow } from '../state/persist';
import { useUI, type Quality } from '../state/ui';
import { player } from '../controls/Player';
import { Icon } from './icons';
import { PRESETS } from '../presets/galleries';
import { importFile } from './TopBar';

function Dialog({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const close = () => useUI.getState().set({ panel: 'none' });
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return (
    <div className="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog panel" style={wide ? { width: 720 } : undefined} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="btn ghost" onClick={close} title="Close (Esc)"><Icon name="close" /></button>
        </header>
        <div className="body">{children}</div>
      </div>
    </div>
  );
}

/** Open a fresh, editable copy of a preset gallery. */
export async function openPreset(id: string) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return;
  await saveNow();
  openDoc(preset.build(), newId('g'));
  await saveNow();
  useUI.getState().set({ panel: 'none' });
  useUI.getState().toast(`Opened your own copy of “${preset.title}”.`);
}

export function SlotsDialog() {
  const [slots, setSlots] = useState<SlotInfo[] | null>(null);
  const current = useGallery((s) => s.slotId);
  const viewOnly = useUI((s) => s.viewOnly);
  const tab = useUI((s) => s.galleriesTab);
  const setTab = (t: 'mine' | 'presets') => useUI.getState().set({ galleriesTab: t });
  const refresh = async () => setSlots(await listSlots());
  useEffect(() => {
    void saveNow().then(refresh);
  }, []);

  const open = async (id: string) => {
    await saveNow();
    const doc = await loadSlot(id);
    if (doc) {
      openDoc(doc, id);
      useUI.getState().set({ panel: 'none' });
    } else useUI.getState().toast('That gallery could not be opened.', 'error');
  };
  const create = async (kind: 'empty' | 'starter') => {
    await saveNow();
    openDoc(kind === 'empty' ? emptyDoc('New gallery') : starterGallery(), newId('g'));
    await saveNow();
    useUI.getState().set({ panel: 'none' });
  };
  const duplicate = async (id: string) => {
    await saveNow();
    const doc = await loadSlot(id);
    if (!doc) return;
    openDoc({ ...doc, name: doc.name + ' (copy)' }, newId('g'));
    await saveNow();
    await refresh();
  };
  const remove = async (s: SlotInfo) => {
    if (!confirm(`Delete “${s.name}” from this browser? This cannot be undone. Export it first if you want to keep a copy.`)) return;
    await deleteSlot(s.id);
    if (s.id === current) openDoc(emptyDoc('New gallery'), newId('g'));
    await refresh();
  };

  return (
    <Dialog title="Galleries" wide>
      <div className="dialog-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>
          Your galleries{slots ? <span className="count">{slots.length}</span> : null}
        </button>
        <button role="tab" aria-selected={tab === 'presets'} className={tab === 'presets' ? 'on' : ''} onClick={() => setTab('presets')}>
          Presets<span className="count">{PRESETS.length}</span>
        </button>
      </div>
      {tab === 'presets' ? (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>
            Ready-made galleries of public-domain art from Wikimedia. Opening one makes your own copy, saved with your galleries, to visit or change.
          </p>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.id} className="preset" onClick={() => void openPreset(p.id)}>
                <b>{p.title}</b>
                <span>{p.blurb}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
      <p className="muted small" style={{ marginTop: 0 }}>
        Galleries are saved automatically in this browser. Export one as JSON to back it up or share it.
      </p>
      {slots === null && <div className="status">Loading…</div>}
      {slots?.length === 0 && (
        <div className="status">
          No saved galleries yet. <button className="btn mini" onClick={() => setTab('presets')}>Browse the presets</button>
        </div>
      )}
      {slots?.map((s) => (
        <div key={s.id} className={`slot ${s.id === current ? 'cur' : ''}`}>
          <div className="meta">
            <b>{s.name}</b>
            <span className="muted small">
              {s.pieces} pieces · {s.paintings} works · {new Date(s.updated).toLocaleString()}
            </span>
          </div>
          {s.id === current ? <span className="chip small">Open</span> : <button className="btn" onClick={() => void open(s.id)}>Open</button>}
          {!viewOnly && <button className="btn ghost" onClick={() => void duplicate(s.id)} title="Duplicate">Copy</button>}
          {!viewOnly && <button className="btn ghost danger" onClick={() => void remove(s)} title="Delete"><Icon name="erase" /></button>}
        </div>
      ))}
      {!viewOnly && (
        <div className="row" style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => void create('empty')}>New empty gallery</button>
          <button className="btn" onClick={() => void create('starter')}>New from starter room</button>
          <label className="btn">
            <Icon name="upload" /> Import JSON
            <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { importFile(f); useUI.getState().set({ panel: 'none' }); } e.target.value = ''; }} />
          </label>
        </div>
      )}
      {viewOnly && (
        <label className="btn" style={{ marginTop: 12 }}>
          <Icon name="upload" /> Open a gallery file
          <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { importFile(f); useUI.getState().set({ panel: 'none' }); } e.target.value = ''; }} />
        </label>
      )}
        </>
      )}
    </Dialog>
  );
}

export function HelpDialog() {
  const quality = useUI((s) => s.quality);
  return (
    <Dialog title="Controls and settings" wide>
      <div className="row" style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
        <span className="muted">Graphics quality</span>
        <span className="seg">
          {(['low', 'medium', 'high'] as Quality[]).map((q) => (
            <button key={q} className={quality === q ? 'on' : ''} onClick={() => useUI.getState().set({ quality: q })}>
              {q[0].toUpperCase() + q.slice(1)}
            </button>
          ))}
        </span>
        <span className="small muted">High adds ambient occlusion, more lights and sharper shadows.</span>
      </div>
      <div className="help-cols">
        <div>
          <h4>Build mode</h4>
          <dl className="keys">
            <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Fly where the camera points</dd>
            <dt><kbd>Z</kbd>, <kbd>X</kbd></dt><dd>Straight up, straight down</dd>
            <dt><kbd>Shift</kbd></dt><dd>Fly faster</dd>
            <dt>Right-drag</dt><dd>Look around</dd>
            <dt>Wheel</dt><dd>Move forward and back</dd>
            <dt>Click</dt><dd>Place, select or erase</dd>
            <dt>Drag</dt><dd>Place a row of walls or an area of floor</dd>
            <dt><kbd>Shift</kbd> + drag</dt><dd>Walls around a whole room</dd>
            <dt><kbd>R</kbd></dt><dd>Rotate</dd>
            <dt><kbd>PgUp</kbd> <kbd>PgDn</kbd></dt><dd>Raise or lower the build level (also <kbd>Shift</kbd> + wheel)</dd>
            <dt><kbd>G</kbd></dt><dd>Switch between 1 m and 2 m grid</dd>
            <dt><kbd>F</kbd> / middle-click</dt><dd>Picker: copy the item under the cursor into your tool</dd>
            <dt><kbd>Del</kbd></dt><dd>Delete the item under the cursor</dd>
            <dt><kbd>1</kbd>–<kbd>0</kbd></dt><dd>Quick tools</dd>
            <dt><kbd>P</kbd></dt><dd>Art browser</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></dt><dd>Undo, redo</dd>
            <dt><kbd>Esc</kbd></dt><dd>Cancel, deselect</dd>
          </dl>
        </div>
        <div>
          <h4>Walk mode</h4>
          <dl className="keys">
            <dt>Click / left-drag</dt><dd>Look around. A click captures the mouse (<kbd>Esc</kbd> releases it); dragging works too</dd>
            <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk</dd>
            <dt><kbd>Shift</kbd></dt><dd>Run</dd>
            <dt><kbd>Space</kbd></dt><dd>Jump</dd>
            <dt><kbd>Tab</kbd> / <kbd>V</kbd></dt><dd>Switch between Build and Walk</dd>
          </dl>
          <h4 style={{ marginTop: 16 }}>Gamepad</h4>
          <dl className="keys">
            <dt>Left stick</dt><dd>Move</dd>
            <dt>Right stick</dt><dd>Look</dd>
            <dt>RT / LT</dt><dd>Fly up, down</dd>
            <dt>Ⓐ</dt><dd>Place at the centre dot (Build), jump (Walk)</dd>
            <dt>Ⓑ · Ⓧ · Ⓨ</dt><dd>Delete · rotate · switch mode</dd>
            <dt>LB / RB</dt><dd>Previous / next tool</dd>
            <dt>D-pad ↑ ↓</dt><dd>Build level</dd>
            <dt>View button</dt><dd>Undo</dd>
          </dl>
          <h4 style={{ marginTop: 16 }}>Touch</h4>
          <p className="small muted" style={{ margin: 0 }}>Phones and tablets are for visiting: left thumb walks, drag elsewhere to look.</p>
        </div>
      </div>
      <div className="row" style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button
          className="btn"
          onClick={() => {
            useGallery.getState().setSpawn({ pos: [player.pos.x, Math.max(1.62, player.pos.y), player.pos.z], yaw: player.yaw, pitch: Math.max(-0.4, Math.min(0.3, player.pitch)) });
            useUI.getState().toast('Visitors will start where you are standing now.');
          }}
        >
          <Icon name="spawn" /> Set visitor start point here
        </button>
      </div>
    </Dialog>
  );
}

export function CreditsDialog() {
  const paintings = useGallery((s) => s.doc.paintings);
  const unique = [...new Map(paintings.map((p) => [p.file, p])).values()];
  return (
    <Dialog title="Art in this gallery">
      <p className="muted small" style={{ marginTop: 0 }}>
        Images come from Wikimedia Commons and are used under their free licences. Follow each link for the full licence and author details.
      </p>
      {unique.length === 0 && <div className="status">No works hung yet.</div>}
      {unique.map((p) => (
        <div key={p.file} className="credit">
          <div><b>{p.title}</b>{p.artist ? `, ${p.artist}` : ''}{p.date ? ` (${p.date})` : ''}</div>
          <div className="small muted">
            {p.license ?? 'See licence on Commons'} · <a href={p.pageUrl} target="_blank" rel="noreferrer">{p.file}</a>
          </div>
        </div>
      ))}
      <p className="small muted">
        Whitebox is a fan-made sandbox inspired by gallery-building games. Data from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a> (CC0).
      </p>
    </Dialog>
  );
}
