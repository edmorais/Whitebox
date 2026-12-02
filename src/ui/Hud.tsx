import { useEffect, useRef, useState } from 'react';
import { PIECES } from '../core/catalog';
import { FIXTURE_LABEL } from '../core/placement';
import { Input, onStick, stick } from '../controls/input';
import { useUI } from '../state/ui';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast panel ${t.tone}`}>{t.text}</div>
      ))}
    </div>
  );
}

function useDevice() {
  const [d, setD] = useState(Input.device);
  useEffect(() => Input.onDevice(setD), []);
  return d;
}

export function Crosshair() {
  const mode = useUI((s) => s.mode);
  const locked = useUI((s) => s.pointerLocked);
  const device = useDevice();
  if (mode === 'build' && device !== 'gamepad') return null;
  if (mode === 'walk' && !locked && device !== 'gamepad' && device !== 'touch') return null;
  return <div className={`crosshair ${mode === 'walk' ? 'dot' : ''}`} />;
}

export function Plaque() {
  const plaque = useUI((s) => s.plaque);
  if (!plaque) return null;
  const p = JSON.parse(plaque) as { title: string; artist: string; date: string; license: string; w: number | null; h: number | null };
  const size = p.w && p.h ? `${Math.round(p.w * 100)} × ${Math.round(p.h * 100)} cm` : '';
  return (
    <div className="plaque">
      <h3>{p.title}</h3>
      <p>{[p.artist, p.date].filter(Boolean).join(', ')}</p>
      {(size || p.license) && <p style={{ marginTop: 4, fontSize: 11.5 }}>{[size, p.license].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

export function WalkHint() {
  const mode = useUI((s) => s.mode);
  const locked = useUI((s) => s.pointerLocked);
  const panel = useUI((s) => s.panel);
  const dismissed = useUI((s) => s.walkHintDismissed);
  const device = useDevice();
  if (mode !== 'walk' || locked || dismissed || device === 'touch' || device === 'gamepad' || panel !== 'none') return null;
  return <div className="hint panel">Click to look around (or drag) · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk · <kbd>Tab</kbd> to build</div>;
}

export function TouchStick() {
  const ref = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState(() => {
    try { return !localStorage.getItem('whitebox:touchTip'); } catch { return true; }
  });
  useEffect(() => onStick(() => {
    const el = ref.current;
    if (!el || !knob.current) return;
    el.style.display = stick.active ? 'block' : 'none';
    el.style.left = stick.ox + 'px';
    el.style.top = stick.oy + 'px';
    knob.current.style.transform = `translate(${stick.x * 36}px, ${stick.y * 36}px)`;
    if (stick.active && tip) {
      setTip(false);
      try { localStorage.setItem('whitebox:touchTip', '1'); } catch { /* ignore */ }
    }
  }), [tip]);
  return (
    <>
      <div ref={ref} className="stick" style={{ display: 'none' }}><div ref={knob} className="knob" /></div>
      {tip && <div className="touch-tip panel">Left thumb: walk · drag elsewhere: look around</div>}
    </>
  );
}

export function StatusBar() {
  const tool = useUI((s) => s.tool);
  const level = useUI((s) => s.level);
  const step = useUI((s) => s.step);
  let label = 'Select';
  if (tool.t === 'piece') label = PIECES[tool.kind].label;
  else if (tool.t === 'fixture') label = FIXTURE_LABEL[tool.kind];
  else if (tool.t === 'painting') label = 'Hang: ' + tool.art.title;
  else if (tool.t === 'erase') label = 'Erase';
  else if (tool.t === 'paint') label = 'Paint';
  else if (tool.t === 'pick') label = 'Picker';
  return (
    <div className="statusbar panel hide-narrow">
      <span>{label}</span>
      <span className="muted">Level {level} m</span>
      <span className="muted">Grid {step} m</span>
      <span className="muted"><kbd>H</kbd> controls</span>
    </div>
  );
}
