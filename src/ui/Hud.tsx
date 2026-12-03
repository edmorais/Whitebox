import { useEffect, useMemo, useRef, useState } from 'react';
import { useGallery } from '../state/gallery';
import { ENVIRONMENTS } from '../world/Environment';
import { LOOK_META } from '../render/looks';
import { tourRoute } from '../world/tour';
import { TOUR_DWELL, resumeStop, tourControls } from '../world/TourController';
import { fmtTime } from './TopBar';
import { uiToast } from '../audio/sfx';
import { PIECES } from '../core/catalog';
import { FIXTURE_LABEL } from '../core/placement';
import { Input, onStick, stick } from '../controls/input';
import { useUI } from '../state/ui';
import ART from '../presets/art.json';
import { Icon } from './icons';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const seen = useRef(0);
  useEffect(() => {
    const last = toasts[toasts.length - 1];
    if (last && last.id > seen.current) { seen.current = last.id; uiToast(last.tone === 'error'); }
  }, [toasts]);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast panel ${t.tone}`} role={t.tone === 'error' ? 'alert' : undefined}>
          <Icon name={t.tone === 'error' ? 'alert' : 'check'} size={16} />
          <span>{t.text}</span>
          <i className="toast-life" />
        </div>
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

type PlaqueData = { title: string; artist: string; date: string; license: string; w: number | null; h: number | null; note?: string };

/**
 * The museum label for the work in front of you. It waits for a steady look
 * before easing in (so it does not flicker as you glance around) and fades
 * out when you look away.
 */
export function Plaque() {
  const plaque = useUI((s) => s.plaque);
  const touring = useUI((s) => !!s.tour);
  const [shown, setShown] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (plaque) {
      if (plaque === shown) { setLeaving(false); return; }
      const t = setTimeout(() => { setShown(plaque); setLeaving(false); }, shown ? 150 : 380);
      return () => clearTimeout(t);
    }
    if (!shown) return;
    setLeaving(true);
    const t = setTimeout(() => { setShown(null); setLeaving(false); }, 220);
    return () => clearTimeout(t);
  }, [plaque, shown]);
  if (!shown || touring) return null;
  const p = JSON.parse(shown) as PlaqueData;
  const size = p.w && p.h ? `${Math.round(p.w * 100)} × ${Math.round(p.h * 100)} cm` : '';
  return (
    <div className={`plaque ${leaving ? 'leaving' : ''}`} key={p.title}>
      <h3>{p.title}</h3>
      <p>{[p.artist, p.date].filter(Boolean).join(', ')}</p>
      {(size || p.license) && <p className="plaque-meta">{[size, p.license].filter(Boolean).join(' · ')}</p>}
      {p.note && <p className="plaque-note">{p.note}</p>}
    </div>
  );
}

const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const titled = new Set<string>();

/** The gallery's name, fading in the first time you walk it. */
export function TitleCard() {
  const mode = useUI((s) => s.mode);
  const preparing = useUI((s) => s.preparing);
  const slot = useGallery((s) => s.slotId);
  const [card, setCard] = useState<{ name: string; line: string; hint: string; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (mode !== 'walk' || preparing || titled.has(slot)) return;
    titled.add(slot);
    const doc = useGallery.getState().doc;
    const look = useUI.getState().lookOverride ?? doc.look ?? 'realistic';
    const n = doc.paintings.length;
    const line = [
      `${n} work${n === 1 ? '' : 's'}`,
      `${ENVIRONMENTS[doc.environment].label}, ${fmtTime(doc.time)}`,
      look !== 'realistic' ? LOOK_META[look].label : '',
    ].filter(Boolean).join(' · ');
    const hint = n ? (TOUCH ? 'Tap Guided tour to be shown around' : 'Press T for a guided tour') : '';
    setCard({ name: doc.name, line, hint, key: performance.now() });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCard(null), 5600);
  }, [mode, preparing, slot]);
  if (!card) return null;
  return (
    <div className="title-card" key={card.key} role="status">
      <span className="title-kicker">Now showing</span>
      <h1>{card.name}</h1>
      <p>{card.line}</p>
      {card.hint && <p className="title-hint">{card.hint}</p>}
    </div>
  );
}

/** Start a guided tour (walk mode). */
export function TourButton() {
  const mode = useUI((s) => s.mode);
  const touring = useUI((s) => !!s.tour);
  const doc = useGallery((s) => s.doc);
  const slot = useGallery((s) => s.slotId);
  const stops = useUI((s) => s.tourStops);
  const resume = useMemo(() => resumeStop(doc, slot, stops), [doc, slot, stops]);
  const any = doc.paintings.some((p) => p.tour !== 0);
  if (mode !== 'walk' || touring || !any) return null;
  return (
    <button className="tour-btn panel" onClick={() => tourControls.start()} title={resume ? `Resume the guided tour at stop ${resume + 1} (T)` : 'Guided tour (T)'}>
      <Icon name="tour" size={16} /> {resume ? 'Resume tour' : 'Guided tour'}
    </button>
  );
}

/** The tour's label and controls. */
export function TourPanel() {
  const tour = useUI((s) => s.tour);
  const doc = useGallery((s) => s.doc);
  const route = useMemo(() => tourRoute(doc), [doc]);
  if (!tour) return null;
  const p = route[tour.i];
  if (!p) return null;
  return (
    <div className="tour-panel panel" role="region" aria-label="Guided tour">
      <div className="tour-head">
        <span>Guided tour</span>
        <span className="tour-count">{tour.i + 1} of {route.length}</span>
      </div>
      <div className="tour-label" key={p.id}>
        <h3>{p.title}</h3>
        <p>{[p.artist, p.date].filter(Boolean).join(', ')}</p>
        {p.note && <p className="tour-note">{p.note}</p>}
      </div>
      <div className="tour-ctl">
        <button className="btn ghost icon" onClick={() => tourControls.step(-1)} disabled={tour.i === 0} title="Previous (Q)" aria-label="Previous work"><Icon name="prev" /></button>
        <button className="btn icon" onClick={() => tourControls.togglePlay()} title={tour.playing ? 'Pause (Space)' : 'Play (Space)'} aria-label={tour.playing ? 'Pause' : 'Play'}>
          <Icon name={tour.playing ? 'pause' : 'play'} />
        </button>
        <button className="btn ghost icon" onClick={() => tourControls.step(1)} disabled={tour.i >= route.length - 1} title="Next (E)" aria-label="Next work"><Icon name="next" /></button>
        <span className="photo-spacer" />
        <button className="btn ghost" onClick={() => tourControls.stop()} title="End the tour (T, or just walk away)"><Icon name="close" /> End</button>
      </div>
      {tour.playing && <i className="tour-progress" key={`${tour.i}-p`} style={{ animationDuration: `${TOUR_DWELL + 1.8}s` }} />}
    </div>
  );
}

export function WalkHint() {
  const mode = useUI((s) => s.mode);
  const locked = useUI((s) => s.pointerLocked);
  const panel = useUI((s) => s.panel);
  const dismissed = useUI((s) => s.walkHintDismissed);
  const viewOnly = useUI((s) => s.viewOnly);
  const device = useDevice();
  // Mouse and keyboard help only: phones (view-only) have their own touch tip.
  if (mode !== 'walk' || locked || dismissed || viewOnly || device === 'touch' || device === 'gamepad' || panel !== 'none') return null;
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

type ArtEntry = { title: string; artist?: string; date?: string; thumb: string };
const LOADING_ART = (Object.values(ART) as ArtEntry[]).filter((a) => a.thumb);

/** Shown while shaders compile: one painting from the collection, with its label. */
export function Preparing() {
  const [art] = useState(() => LOADING_ART[Math.floor(Math.random() * LOADING_ART.length)]);
  const [state, setState] = useState<'loading' | 'in' | 'none'>(art ? 'loading' : 'none');
  return (
    <div className="preparing panel" role="status" aria-live="polite">
      {art && state !== 'none' && (
        <div className={`prep-art ${state === 'in' ? 'in' : ''}`}>
          <img
            src={art.thumb} alt="" onLoad={() => setState('in')} onError={() => setState('none')}
            // A cached image can finish loading before the handler is attached.
            ref={(el) => { if (el?.complete && el.naturalWidth > 0) queueMicrotask(() => setState('in')); }}
          />
        </div>
      )}
      <div className="prep-text">
        <div className="prep-title">Preparing the gallery</div>
        <div className="prep-bar"><span /></div>
        {art && state === 'in' ? (
          <div className="prep-caption"><i>{art.title}</i>{[art.artist, art.date].filter(Boolean).join(', ')}</div>
        ) : (
          <div className="prep-caption">Compiling shaders. This takes a moment on the first visit.</div>
        )}
      </div>
    </div>
  );
}
