import { useEffect, useRef, useState } from 'react';
import { LOOK_IDS } from '../core/serialize';
import { LOOK_META } from '../render/looks';
import { captureFrame, type Crop } from '../render/capture';
import { useGallery } from '../state/gallery';
import { chooseLook, useLook } from '../state/look';
import { useUI, type PhotoFrame } from '../state/ui';
import { ENVIRONMENTS } from '../world/Environment';
import { focusMark, onFocusMark } from '../world/PhotoController';
import { shutter } from '../audio/sfx';
import { Icon } from './icons';
import { fmtTime } from './TopBar';

const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const FRAMES: { id: PhotoFrame; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Screen', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: 'postcard', label: 'Postcard', ratio: 3 / 2 },
];

/** The framed part of the screen, in CSS pixels, leaving room for the panel. */
export function frameRect(): Crop {
  const W = window.innerWidth, H = window.innerHeight;
  const frame = FRAMES.find((f) => f.id === useUI.getState().photoFrame)!;
  if (!frame.ratio) return { x: 0, y: 0, w: W, h: H };
  const panel = document.querySelector<HTMLElement>('.photo-panel')?.offsetHeight ?? 120;
  const m = 18;
  const aw = W - m * 2, ah = Math.max(80, H - panel - m * 3);
  let w = aw, h = aw / frame.ratio;
  if (h > ah) { h = ah; w = ah * frame.ratio; }
  return { x: Math.round((W - w) / 2), y: Math.round(m + (ah - h) / 2), w: Math.round(w), h: Math.round(h) };
}

/** Paper, the picture inset with a soft shadow, and a handwritten-feeling caption. */
function postcard(photo: HTMLCanvasElement): HTMLCanvasElement {
  const w = photo.width, h = photo.height;
  const pad = Math.round(w * 0.05);
  const capH = Math.round(w * 0.12);
  const c = document.createElement('canvas');
  c.width = w + pad * 2;
  c.height = h + pad * 2 + capH;
  const g = c.getContext('2d')!;
  // Warm paper with a faint grain.
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 0, c.width, c.height);
  const grain = g.createImageData(c.width, c.height);
  for (let i = 0; i < grain.data.length; i += 4) {
    const v = Math.random() * 18;
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = 120 + v;
    grain.data[i + 3] = 10;
  }
  g.putImageData(grain, 0, 0);
  g.fillStyle = '#f4efe4';
  g.globalAlpha = 0.6;
  g.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 1;
  g.shadowColor = 'rgba(40, 30, 20, 0.28)';
  g.shadowBlur = pad * 0.35;
  g.shadowOffsetY = pad * 0.08;
  g.drawImage(photo, pad, pad);
  g.shadowColor = 'transparent';
  const doc = useGallery.getState().doc;
  const look = useUI.getState().lookOverride ?? doc.look ?? 'realistic';
  const base = h + pad * 2;
  g.fillStyle = '#2a2520';
  g.textBaseline = 'alphabetic';
  g.font = `700 ${Math.round(capH * 0.32)}px Syne, 'DM Sans', sans-serif`;
  g.fillText(doc.name, pad, base + capH * 0.42);
  g.fillStyle = '#6f675c';
  g.font = `400 ${Math.round(capH * 0.2)}px 'DM Sans', system-ui, sans-serif`;
  const env = ENVIRONMENTS[doc.environment].label;
  g.fillText(`${env} · ${fmtTime(doc.time)} · ${LOOK_META[look].label}`, pad, base + capH * 0.78);
  g.textAlign = 'right';
  g.font = `700 ${Math.round(capH * 0.2)}px Syne, 'DM Sans', sans-serif`;
  g.fillStyle = '#2a2520';
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${Math.round(capH * 0.016)}px`;
  const brand = 'WHITEBOX';
  const right = w + pad;
  const baseline = base + capH * 0.78;
  g.fillText(brand, right, baseline);
  // The cube mark, drawn just left of the wordmark.
  const bw = g.measureText(brand).width;
  const s = (capH * 0.24) / 28;
  g.save();
  g.translate(right - bw - 30 * s - capH * 0.08, baseline - 26 * s);
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineWidth = 2;
  g.strokeStyle = '#2a2520';
  g.stroke(new Path2D('M15 2L28 8.5V20.5L15 27L2 20.5V8.5Z'));
  g.globalAlpha = 0.45;
  g.stroke(new Path2D('M2 8.5L15 15L28 8.5M15 15V27'));
  g.globalAlpha = 1;
  g.fillStyle = '#c99a3e';
  g.fill(new Path2D('M5.5 11.2l6 3v6l-6-3z'));
  g.restore();
  return c;
}

const slug = (s: string) => s.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'gallery';

/** Take the picture: render the framed view at high resolution and keep it for saving or sharing. */
export function takePhoto() {
  const ui = useUI.getState();
  if (!ui.photo) return;
  const crop = frameRect();
  const shot = captureFrame(crop, 2);
  if (!shot) { ui.toast('Could not take the picture.', 'error'); return; }
  const canvas = ui.photoFrame === 'postcard' ? postcard(shot) : shot;
  shutter();
  document.querySelector('.photo-flash')?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
  const name = `${slug(useGallery.getState().doc.name)}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
  canvas.toBlob((blob) => {
    if (!blob) { useUI.getState().toast('Could not take the picture.', 'error'); return; }
    const prev = useUI.getState().photoShot;
    if (prev) URL.revokeObjectURL(prev.url);
    useUI.getState().set({ photoShot: { url: URL.createObjectURL(blob), blob, name } });
  }, 'image/png');
}

function save() {
  const shot = useUI.getState().photoShot;
  if (!shot) return;
  const a = document.createElement('a');
  a.href = shot.url;
  a.download = shot.name;
  a.click();
  useUI.getState().toast('Picture saved to your downloads.');
}

const canShareFiles = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};

async function share() {
  const shot = useUI.getState().photoShot;
  if (!shot) return;
  const file = new File([shot.blob], shot.name, { type: 'image/png' });
  try {
    await navigator.share({ files: [file], title: useGallery.getState().doc.name });
  } catch {
    /* the person closed the share sheet */
  }
}

function FocusReticle() {
  const [, bump] = useState(0);
  useEffect(() => onFocusMark(() => bump((n) => n + 1)), []);
  if (!focusMark.at) return null;
  return <span key={focusMark.at} className="photo-focus" style={{ left: focusMark.x, top: focusMark.y }} />;
}

/** Photo mode: the framing overlay, the camera panel and the picture just taken. */
export function PhotoMode() {
  const ui = useUI();
  const look = useLook();
  const time = useGallery((s) => s.doc.time);
  const [rect, setRect] = useState<Crop>(() => frameRect());
  const panelRef = useRef<HTMLDivElement>(null);
  const share_ = useRef(canShareFiles());

  // Keep the frame in step with the window and the panel's size.
  useEffect(() => {
    const update = () => setRect(frameRect());
    update();
    const ro = new ResizeObserver(update);
    if (panelRef.current) ro.observe(panelRef.current);
    addEventListener('resize', update);
    return () => { ro.disconnect(); removeEventListener('resize', update); };
  }, [ui.photoFrame]);

  const framed = ui.photoFrame !== 'free';
  return (
    <div className="photo-mode" aria-label="Photo mode">
      {framed && (
        <div className={`photo-frame ${ui.photoFrame === 'postcard' ? 'postcard' : ''}`} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
          {ui.photoGrid && <span className="photo-grid" />}
        </div>
      )}
      {!framed && ui.photoGrid && <div className="photo-frame bare" style={{ left: 0, top: 0, width: '100%', height: '100%' }}><span className="photo-grid" /></div>}
      <FocusReticle />
      <div className="photo-flash" />

      <div className="photo-panel panel" ref={panelRef}>
        <div className="photo-row">
          <div className="seg" role="group" aria-label="Frame">
            {FRAMES.map((f) => (
              <button key={f.id} className={ui.photoFrame === f.id ? 'on' : ''} onClick={() => ui.set({ photoFrame: f.id })}>{f.label}</button>
            ))}
          </div>
          <button className={`btn ghost icon ${ui.photoGrid ? 'on' : ''}`} aria-pressed={ui.photoGrid} title="Rule-of-thirds grid" onClick={() => ui.set({ photoGrid: !ui.photoGrid })}>
            <Icon name="grid" />
          </button>
          <span className="photo-spacer" />
          <button className="btn ghost photo-done" onClick={() => ui.set({ photo: false, photoShot: null, photoFocus: null })} title="Leave photo mode (Esc)" aria-label="Leave photo mode">
            <Icon name="close" /> <span>Done</span>
          </button>
        </div>
        <div className="photo-row">
          <label className="photo-ctl" title="Focal length">
            <span>Lens</span>
            <input type="range" min={16} max={135} step={1} value={ui.photoMm} onChange={(e) => ui.set({ photoMm: +e.target.value })} />
            <b>{ui.photoMm} mm</b>
          </label>
          <label className="photo-ctl" title="Depth of field: click the scene to choose what is sharp">
            <span>Blur</span>
            <input type="range" min={0} max={1} step={0.02} value={ui.photoAperture} onChange={(e) => ui.set({ photoAperture: +e.target.value })} />
            <b>{ui.photoFocus === null ? (TOUCH ? 'Tap to focus' : 'Click to focus') : `${ui.photoFocus < 10 ? ui.photoFocus.toFixed(1) : Math.round(ui.photoFocus)} m`}</b>
          </label>
          <label className="photo-ctl time-ctl" title="Time of day">
            <span>Time</span>
            <input type="range" min={0} max={24} step={0.05} value={time} onChange={(e) => useGallery.getState().setTime(parseFloat(e.target.value))} />
            <b>{fmtTime(time)}</b>
          </label>
          <div className="photo-looks" role="group" aria-label="Look">
            {LOOK_IDS.map((id) => (
              <button key={id} className={id === look ? 'on' : ''} title={LOOK_META[id].label} aria-pressed={id === look} onClick={() => chooseLook(id)} style={{ background: LOOK_META[id].swatch }} />
            ))}
          </div>
          <button className="shutter" onClick={takePhoto} title="Take the picture (Enter)" aria-label="Take the picture">
            <span />
          </button>
        </div>
      </div>

      {ui.photoShot && (
        <div className="photo-result panel" role="dialog" aria-label="Your picture">
          <img src={ui.photoShot.url} alt="The picture you just took" />
          <div className="photo-result-actions">
            <button className="btn primary" onClick={save}><Icon name="download" /> Save</button>
            {share_.current && <button className="btn" onClick={() => void share()}><Icon name="link" /> Share</button>}
            <button className="btn ghost" onClick={() => ui.set({ photoShot: null })}>Take another</button>
          </div>
        </div>
      )}
    </div>
  );
}
