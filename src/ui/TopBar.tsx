import { useEffect, useRef, useState } from 'react';
import { ENV_IDS, docFromJSON, downloadJSON, ImportError } from '../core/serialize';
import type { EnvId } from '../core/types';
import { useGallery } from '../state/gallery';
import { onSaveState, openDoc, saveNow, saveState } from '../state/persist';
import { useUI } from '../state/ui';
import { ENVIRONMENTS } from '../world/Environment';
import { Icon } from './icons';
import { installApp } from '../pwa';
import { newId } from '../core/grid';

export const fmtTime = (t: number) => {
  const h = Math.floor(t) % 24;
  const m = Math.floor((t - Math.floor(t)) * 60);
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

/** A small framed-picture mark. */
export function Logo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="4" width="19" height="16" rx="1.5" fill="#f4f1ea" />
      <rect x="5" y="6.5" width="14" height="11" fill="#2a2f3a" />
      <path d="M5 17.5l4.5-5 3 3 2-2 4.5 4z" fill="#e8c26a" />
      <circle cx="15.5" cy="9.5" r="1.4" fill="#e8c26a" />
    </svg>
  );
}

/** The wordmark doubles as the app menu: galleries, export, import, credits. */
function BrandMenu({ onImport }: { onImport: () => void }) {
  const [open, setOpen] = useState(false);
  const viewOnly = useUI((s) => s.viewOnly);
  const installable = useUI((s) => s.installable);
  const root = useRef<HTMLDivElement>(null);
  const set = useUI((s) => s.set);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('.brand')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(root.current?.querySelectorAll<HTMLButtonElement>('.menu button') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }
    };
    addEventListener('pointerdown', outside, true);
    addEventListener('keydown', key, true);
    root.current?.querySelector<HTMLButtonElement>('.menu button')?.focus();
    return () => {
      removeEventListener('pointerdown', outside, true);
      removeEventListener('keydown', key, true);
    };
  }, [open]);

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
        <span>White<b>box</b></span>
        <svg className="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="menu panel" role="menu">
          {item('folder', 'Galleries', () => set({ panel: 'slots' }), 'Yours and presets')}
          {!viewOnly && item('download', 'Export gallery', () => downloadJSON(useGallery.getState().doc), 'JSON file')}
          {!viewOnly && item('upload', 'Import gallery', onImport, 'JSON file')}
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
  const env = useGallery((s) => s.doc.environment);
  const time = useGallery((s) => s.doc.time);
  const canUndo = useGallery((s) => s.past.length > 0);
  const canRedo = useGallery((s) => s.future.length > 0);
  const mode = useUI((s) => s.mode);
  const viewOnly = useUI((s) => s.viewOnly);
  const timeFlow = useUI((s) => s.timeFlow);
  const set = useUI((s) => s.set);
  const [save, setSave] = useState(saveState);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => onSaveState(() => setSave(saveState)), []);

  const night = time < 6.3 || time > 18.7;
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
        <select className="sel" value={env} aria-label="Environment" onChange={(e) => useGallery.getState().setEnvironment(e.target.value as EnvId)}>
          {ENV_IDS.map((id) => (
            <option key={id} value={id}>{ENVIRONMENTS[id].label}</option>
          ))}
        </select>
        <div className="time" title="Time of day">
          <Icon name={night ? 'moon' : 'sun'} size={16} />
          <input
            type="range" min={0} max={24} step={0.05} value={time} aria-label="Time of day"
            onChange={(e) => useGallery.getState().setTime(parseFloat(e.target.value))}
          />
          <span className="clock">{fmtTime(time)}</span>
          <button className="btn ghost icon" title={timeFlow ? 'Stop the clock' : 'Let time pass (1 hour every 10 s)'} onClick={() => set({ timeFlow: timeFlow ? 0 : 0.1 })}>
            <Icon name={timeFlow ? 'pause' : 'play'} />
          </button>
        </div>
        {!viewOnly && (
          <>
            <div className="sep" />
            <div className="seg" role="group" aria-label="Mode">
              <button className={mode === 'build' ? 'on' : ''} onClick={() => useUI.getState().setMode('build')} title="Build (Tab)">Build</button>
              <button className={mode === 'walk' ? 'on' : ''} onClick={() => useUI.getState().setMode('walk')} title="Walk (Tab)">Walk</button>
            </div>
          </>
        )}
        <button className="btn ghost icon" onClick={() => set({ panel: 'help' })} title="Controls and settings (H)"><Icon name="help" /></button>
      </div>
    </div>
  );
}
