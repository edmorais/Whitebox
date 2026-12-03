import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ENV_IDS, LOOK_IDS, docFromJSON, downloadJSON, ImportError } from '../core/serialize';
import { LOOK_META } from '../render/looks';
import { chooseLook, useLook } from '../state/look';
import { useGallery } from '../state/gallery';
import { onSaveState, openDoc, saveNow, saveState } from '../state/persist';
import { useUI, type Quality } from '../state/ui';
import { player } from '../controls/Player';
import { ENVIRONMENTS } from '../world/Environment';
import { Icon } from './icons';
import { installApp } from '../pwa';
import { newId } from '../core/grid';
import { usePresence } from './motion';

export const fmtTime = (t: number) => {
  // Round to whole minutes first, so 17.4 reads 17:24 rather than 17:23.
  const total = Math.round(t * 60) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export function importFile(file: File) {
  const ui = useUI.getState();
  file.text().then(
    (text) => {
      try {
        const { doc, skipped } = docFromJSON(text);
        void saveNow();
        openDoc(doc, newId('g'));
        ui.toast(`Imported “${doc.name}”${skipped ? ` (${skipped} invalid items skipped)` : ''}.`);
      } catch (e) {
        ui.toast(e instanceof ImportError ? e.message : 'Could not read that file.', 'error');
      }
    },
    () => ui.toast('Could not read that file.', 'error'),
  );
}

/** The mark: an open white box (a gallery room) with a gilt picture on its far wall. */
export function Logo() {
  return (
    <svg viewBox="0 0 30 28" aria-hidden="true">
      <path d="M15 2L28 8.5V20.5L15 27L2 20.5V8.5Z" fill="none" stroke="#f2efe8" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M2 8.5L15 15L28 8.5M15 15V27" fill="none" stroke="#f2efe8" strokeWidth="1.8" strokeLinejoin="round" opacity="0.45" />
      <path d="M5.5 11.2l6 3v6l-6-3z" fill="#e8c26a" />
    </svg>
  );
}

/** Close a popover on outside clicks and Esc; arrow keys move between its buttons. */
function usePopover(open: boolean, setOpen: (v: boolean) => void, root: RefObject<HTMLDivElement | null>, itemSel: string) {
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>(':scope > button')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = [...(root.current?.querySelectorAll<HTMLButtonElement>(itemSel) ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        if (i < 0 && document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }
    };
    addEventListener('pointerdown', outside, true);
    addEventListener('keydown', key, true);
    root.current?.querySelector<HTMLButtonElement>(itemSel)?.focus();
    return () => {
      removeEventListener('pointerdown', outside, true);
      removeEventListener('keydown', key, true);
    };
  }, [open, setOpen, root, itemSel]);
}

/** Setting and time of day, collapsed into one button with a small panel. */
function SceneMenu() {
  const env = useGallery((s) => s.doc.environment);
  const time = useGallery((s) => s.doc.time);
  const timeFlow = useUI((s) => s.timeFlow);
  const look = useLook();
  const docLook = useGallery((s) => s.doc.look ?? 'realistic');
  const override = useUI((s) => s.lookOverride);
  const viewOnly = useUI((s) => s.viewOnly);
  const volume = useUI((s) => s.volume);
  const muted = useUI((s) => s.muted);
  const murmur = useUI((s) => s.murmur);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  usePopover(open, setOpen, root, '.scene-pop .env-opt, .scene-pop .look-opt');
  const pop = usePresence(open, 140);
  const night = time < 6.3 || time > 18.7;
  return (
    <div className="brand-menu scene-menu" ref={root}>
      <button className={`btn scene-btn ${open ? 'open' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)} title="Setting and time of day">
        <Icon name={night ? 'moon' : 'sun'} size={16} />
        <span className="scene-env">{ENVIRONMENTS[env].label}</span>
        {look !== 'realistic' ? <span className="scene-look" style={{ background: LOOK_META[look].swatch }} title={LOOK_META[look].label} /> : null}
        <span className="scene-time">{fmtTime(time)}</span>
        {timeFlow ? <span className="scene-live" title="The clock is running" /> : null}
        <svg className="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {pop.mounted && (
        <div className={`menu scene-pop panel ${pop.closing ? 'closing' : ''}`} role="dialog" aria-label="Setting and time of day">
          <div className="pop-label">
            Time of day <span className="pop-clock">{fmtTime(time)}</span>
          </div>
          <div className="time">
            <Icon name={night ? 'moon' : 'sun'} size={16} />
            <input
              type="range" min={0} max={24} step={0.05} value={time} aria-label="Time of day"
              onChange={(e) => useGallery.getState().setTime(parseFloat(e.target.value))}
            />
            <button className="btn ghost icon" title={timeFlow ? 'Stop the clock' : 'Let time pass (1 hour every 10 s)'} onClick={() => useUI.getState().set({ timeFlow: timeFlow ? 0 : 0.1 })}>
              <Icon name={timeFlow ? 'pause' : 'play'} />
            </button>
          </div>
          <div className="pop-label">Setting</div>
          <div className="env-grid">
            {ENV_IDS.map((id) => (
              <button key={id} className={`env-opt ${id === env ? 'on' : ''}`} aria-pressed={id === env} onClick={() => useGallery.getState().setEnvironment(id)}>
                {ENVIRONMENTS[id].label}
              </button>
            ))}
          </div>
          <div className="pop-label">
            Look {!viewOnly && <span className="pop-note">Saved with the gallery</span>}
          </div>
          <div className="look-grid">
            {LOOK_IDS.map((id) => (
              <button
                key={id}
                className={`look-opt ${id === look ? 'on' : ''}`}
                aria-pressed={id === look}
                title={LOOK_META[id].hint}
                onClick={() => chooseLook(id)}
              >
                <span className="look-swatch" style={{ background: LOOK_META[id].swatch }} />
                <span>{LOOK_META[id].label}</span>
              </button>
            ))}
          </div>
          {override && override !== docLook ? (
            <div className="look-override">
              Just for you. The gallery's look is {LOOK_META[docLook].label}.
              <button className="btn mini" onClick={() => useUI.getState().set({ lookOverride: null })}>Use it</button>
            </div>
          ) : (
            <p className="pop-hint">Paintings always keep their true colours.</p>
          )}
          <div className="pop-label">Sound</div>
          <div className="time sound-row">
            <button
              className="btn ghost icon" onClick={() => useUI.getState().set({ muted: !muted, ...(muted && volume === 0 ? { volume: 0.5 } : {}) })}
              title={muted ? 'Turn sound on' : 'Mute'} aria-pressed={muted}
            >
              <Icon name={muted || volume === 0 ? 'mute' : 'sound'} />
            </button>
            <input
              type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} aria-label="Volume"
              style={{ '--fill': `${(muted ? 0 : volume) * 100}%` } as CSSProperties}
              onChange={(e) => { const v = parseFloat(e.target.value); useUI.getState().set({ volume: v, muted: v === 0 }); }}
            />
            <span className="pop-clock">{muted ? 'Off' : `${Math.round(volume * 100)}%`}</span>
          </div>
          <label className="pop-check" title="A soft murmur of other visitors indoors while you walk">
            <input type="checkbox" checked={murmur} onChange={(e) => useUI.getState().set({ murmur: e.target.checked })} />
            Murmur of other visitors
          </label>
        </div>
      )}
    </div>
  );
}

const QUALITY_HINT: Record<Quality, string> = {
  low: 'Fastest: fewer lights, simple shadows, no post-processing',
  medium: 'Balanced: glow and colour grading',
  high: 'Best: ambient occlusion, more lights and sharper shadows',
};

/** Visitors in walk mode start where the camera is now. */
export function setSpawnHere() {
  useGallery.getState().setSpawn({
    pos: [player.pos.x, Math.max(1.62, player.pos.y), player.pos.z],
    yaw: player.yaw,
    pitch: Math.max(-0.4, Math.min(0.3, player.pitch)),
  });
  useUI.getState().toast('Visitors will start where you are now.');
}

/** The wordmark doubles as the app menu: galleries, export, import, credits. */
function BrandMenu({ onImport }: { onImport: () => void }) {
  const [open, setOpen] = useState(false);
  const viewOnly = useUI((s) => s.viewOnly);
  const installable = useUI((s) => s.installable);
  const quality = useUI((s) => s.quality);
  const root = useRef<HTMLDivElement>(null);
  const set = useUI((s) => s.set);
  usePopover(open, setOpen, root, '.menu button');
  const pop = usePresence(open, 140);

  const item = (icon: string, label: string, run: () => void, hint?: string) => (
    <button role="menuitem" onClick={() => { setOpen(false); run(); }}>
      <Icon name={icon} /> <span>{label}</span>
      {hint && <span className="hint-text">{hint}</span>}
    </button>
  );

  return (
    <div className="brand-menu" ref={root}>
      <button className={`brand ${open ? 'open' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title="Menu">
        <Logo />
        <span>Whitebox</span>
        <svg className="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {pop.mounted && (
        <div className={`menu panel ${pop.closing ? 'closing' : ''}`} role="menu">
          {item('folder', 'Galleries', () => set({ panel: 'slots' }), 'Yours and presets')}
          {!viewOnly && item('upload', 'Import gallery', onImport, 'JSON file')}
          {!viewOnly && item('download', 'Export gallery', () => downloadJSON(useGallery.getState().doc), 'JSON file')}
          <div className="menu-sep" />
          <div className="menu-row" role="group" aria-label="Graphics quality">
            <Icon name="image" />
            <span>Graphics</span>
            <span className="seg">
              {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                <button key={q} className={quality === q ? 'on' : ''} onClick={() => set({ quality: q })} title={QUALITY_HINT[q]}>
                  {q[0].toUpperCase() + q.slice(1)}
                </button>
              ))}
            </span>
          </div>
          <div className="menu-sep" />
          {item('info', 'Art credits', () => set({ panel: 'credits' }))}
          {installable && item('download', 'Install app', () => void installApp(), 'Works offline')}
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const name = useGallery((s) => s.doc.name);
  const canUndo = useGallery((s) => s.past.length > 0);
  const canRedo = useGallery((s) => s.future.length > 0);
  const mode = useUI((s) => s.mode);
  const viewOnly = useUI((s) => s.viewOnly);
  const set = useUI((s) => s.set);
  const [save, setSave] = useState(saveState);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => onSaveState(() => setSave(saveState)), []);

  return (
    <div className="topbar panel">
      <div className="tb-left">
        <BrandMenu onImport={() => fileRef.current?.click()} />
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
      </div>

      <div className="tb-center">
        {!viewOnly ? (
          <>
            <input
              className="name-input"
              value={name}
              maxLength={80}
              aria-label="Gallery name"
              onChange={(e) => useGallery.getState().setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
            />
            <span className={`save-dot ${save}`} title={save === 'saved' ? 'Saved in this browser' : save === 'saving' ? 'Saving…' : 'Could not save in this browser'} />
          </>
        ) : (
          <span className="name-text">{name}</span>
        )}
      </div>

      <div className="tb-right">
        {!viewOnly && (
          <>
            <button className="btn ghost icon hide-narrow" disabled={!canUndo} onClick={() => useGallery.getState().undo()} title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
            <button className="btn ghost icon hide-narrow" disabled={!canRedo} onClick={() => useGallery.getState().redo()} title="Redo (Ctrl+Y)"><Icon name="redo" /></button>
            <div className="sep hide-narrow" />
          </>
        )}
        <SceneMenu />
        {!viewOnly && (
          <>
            <div className="sep" />
            <div className="seg" role="group" aria-label="Mode">
              <button className={mode === 'build' ? 'on' : ''} onClick={() => useUI.getState().setMode('build')} title="Build (Tab)">Build</button>
              <button className={mode === 'walk' ? 'on' : ''} onClick={() => useUI.getState().setMode('walk')} title="Walk (Tab)">Walk</button>
            </div>
          </>
        )}
        <button className="btn ghost icon" onClick={() => set({ photo: true, photoShot: null, photoFocus: null })} title="Photo mode (C)"><Icon name="camera" /></button>
        <button className="btn ghost icon" onClick={() => set({ panel: 'help' })} title="Controls (H)"><Icon name="help" /></button>
      </div>
    </div>
  );
}
