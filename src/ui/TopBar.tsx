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

export function TopBar() {
  const name = useGallery((s) => s.doc.name);
  const env = useGallery((s) => s.doc.environment);
  const time = useGallery((s) => s.doc.time);
  const canUndo = useGallery((s) => s.past.length > 0);
  const canRedo = useGallery((s) => s.future.length > 0);
  const mode = useUI((s) => s.mode);
  const viewOnly = useUI((s) => s.viewOnly);
  const timeFlow = useUI((s) => s.timeFlow);
  const installable = useUI((s) => s.installable);
  const set = useUI((s) => s.set);
  const [save, setSave] = useState(saveState);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => onSaveState(() => setSave(saveState)), []);

  const night = time < 6.3 || time > 18.7;
  return (
    <div className="topbar panel">
      <div className="brand">
        <Logo />
        <span>White<b>box</b></span>
      </div>
      {!viewOnly && (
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
      )}
      <div className="sep" />
      {!viewOnly && (
        <div className="seg" role="group" aria-label="Mode">
          <button className={mode === 'build' ? 'on' : ''} onClick={() => useUI.getState().setMode('build')} title="Build (Tab)">Build</button>
          <button className={mode === 'walk' ? 'on' : ''} onClick={() => useUI.getState().setMode('walk')} title="Walk (Tab)">Walk</button>
        </div>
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
        <button className="btn ghost" style={{ padding: '0 6px' }} title={timeFlow ? 'Stop the clock' : 'Let time pass (1 hour every 10 s)'} onClick={() => set({ timeFlow: timeFlow ? 0 : 0.1 })}>
          <Icon name={timeFlow ? 'pause' : 'play'} />
        </button>
      </div>
      <div className="spacer" />
      {!viewOnly && (
        <>
          <button className="btn ghost hide-narrow" disabled={!canUndo} onClick={() => useGallery.getState().undo()} title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
          <button className="btn ghost hide-narrow" disabled={!canRedo} onClick={() => useGallery.getState().redo()} title="Redo (Ctrl+Y)"><Icon name="redo" /></button>
        </>
      )}
      <button className="btn" onClick={() => set({ panel: 'slots' })} title="Your galleries"><Icon name="folder" /> <span className="hide-mid">Galleries</span></button>
      {!viewOnly && (
        <>
          <button className="btn" onClick={() => downloadJSON(useGallery.getState().doc)} title="Export this gallery as JSON"><Icon name="download" /> <span className="hide-mid">Export</span></button>
          <button className="btn" onClick={() => fileRef.current?.click()} title="Import a gallery from JSON"><Icon name="upload" /> <span className="hide-mid">Import</span></button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
        </>
      )}
      {installable && (
        <button className="btn hide-narrow" onClick={() => void installApp()} title="Install Whitebox as an app"><Icon name="download" /> <span className="hide-mid">Install</span></button>
      )}
      <button className="btn ghost" onClick={() => set({ panel: 'credits' })} title="Art credits"><Icon name="info" /></button>
      <button className="btn ghost" onClick={() => set({ panel: 'help' })} title="Controls and settings (H)"><Icon name="help" /></button>
    </div>
  );
}
