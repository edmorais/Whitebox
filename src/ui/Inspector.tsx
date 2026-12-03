import type { ReactNode } from 'react';
import { PIECES } from '../core/catalog';
import { FIXTURE_LABEL, paintingOverlaps } from '../core/placement';
import type { FrameStyle, Painting } from '../core/types';
import { useGallery } from '../state/gallery';
import { useUI } from '../state/ui';
import { displaySize } from '../wiki/api';
import { eraseItems, pickTool } from '../world/Build';
import { Icon } from './icons';
import { FRAMES, MaterialPicker } from './Toolbar';

function PaintingInspector({ p }: { p: Painting }) {
  const update = (patch: Partial<Painting>, key?: string) => useGallery.getState().updatePainting(p.id, patch, key);
  const setSize = (w: number) => {
    const ww = Math.max(0.05, Math.min(20, w));
    const h = ww * (p.h / p.w);
    const next = { ...p, w: ww, h };
    if (paintingOverlaps(next, useGallery.getState().doc.paintings)) {
      useUI.getState().toast('That size would overlap another painting.', 'error');
      return;
    }
    update({ w: ww, h }, 'size' + p.id);
  };
  const real = p.realW || p.realH ? displaySize(p) : null;
  const count = useGallery((s) => s.doc.paintings.length);
  return (
    <>
      <img className="thumb" src={p.thumb} alt="" />
      <div>
        <h3>{p.title}</h3>
        <div className="muted">{[p.artist, p.date].filter(Boolean).join(', ')}</div>
      </div>
      <div className="row">
        <span className="lbl">Frame</span>
        <select className="sel" value={p.frame} onChange={(e) => update({ frame: e.target.value as FrameStyle })}>
          {FRAMES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </div>
      <div className="row">
        <span className="lbl">Width</span>
        <input className="num" type="number" step={1} min={5} max={2000} value={Math.round(p.w * 100)} onChange={(e) => setSize(+e.target.value / 100)} /> cm
        <span className="muted small">× {Math.round(p.h * 100)} cm</span>
      </div>
      <div className="row">
        <span className="lbl">Height</span>
        <input type="range" min={0.3} max={8} step={0.05} value={p.pos[1]} onChange={(e) => update({ pos: [p.pos[0], +e.target.value, p.pos[2]] }, 'y' + p.id)} />
        <span className="chip">{p.pos[1].toFixed(2)} m</span>
      </div>
      <div className="row" title="Where this work comes in the guided tour">
        <span className="lbl">Tour</span>
        <select
          className="sel" value={p.tour === 0 ? 'off' : p.tour ? String(p.tour) : 'auto'}
          onChange={(e) => { const v = e.target.value; update({ tour: v === 'auto' ? undefined : v === 'off' ? 0 : +v }); }}
        >
          <option value="auto">Follows the hanging</option>
          <option value="off">Left out</option>
          {Array.from({ length: Math.min(99, count) }, (_, i) => <option key={i} value={i + 1}>Stop {i + 1}</option>)}
        </select>
      </div>
      <textarea
        className="field note-field" rows={3} maxLength={600} placeholder="A note for the label and the guided tour"
        value={p.note ?? ''} onChange={(e) => update({ note: e.target.value || undefined }, 'note' + p.id)}
      />
      <div className="row">
        {real && (
          <button className="btn mini" onClick={() => setSize(real.w)} title="Back to the size recorded on Wikidata">True size</button>
        )}
        <span className="muted small">{real ? `Real size ${Math.round(real.w * 100)} × ${Math.round(real.h * 100)} cm` : 'Real size not recorded'}</span>
      </div>
      <div className="small muted">
        {p.license ?? 'Licence on Commons'} ·{' '}
        <a href={p.pageUrl} target="_blank" rel="noreferrer">Commons page</a>
        {p.qid && (
          <>
            {' · '}
            <a href={`https://www.wikidata.org/wiki/${p.qid}`} target="_blank" rel="noreferrer">Wikidata</a>
          </>
        )}
      </div>
    </>
  );
}

export function Inspector() {
  const sel = useUI((s) => s.selection);
  const doc = useGallery((s) => s.doc);
  if (!sel) return null;
  const close = () => useUI.getState().set({ selection: null });

  let body: ReactNode = null;
  let title = '';
  if (sel.type === 'painting') {
    const p = doc.paintings.find((x) => x.id === sel.id);
    if (!p) return null;
    body = <PaintingInspector p={p} />;
  } else if (sel.type === 'piece') {
    const p = doc.pieces.find((x) => x.id === sel.id);
    if (!p) return null;
    title = PIECES[p.kind].label;
    body = (
      <>
        <div className="muted small">{PIECES[p.kind].hint} · at {p.x}, {p.y}, {p.z}</div>
        <MaterialPicker
          mat={p.mat}
          color={p.color}
          onChange={(m, c) => useGallery.getState().updatePieces([p.id], { ...(m ? { mat: m } : {}), ...(c ? { color: c } : {}) }, 'style' + p.id)}
        />
      </>
    );
  } else {
    const f = doc.fixtures.find((x) => x.id === sel.id);
    if (!f) return null;
    title = FIXTURE_LABEL[f.kind];
    const upd = (patch: Partial<typeof f>, key: string) => useGallery.getState().updateFixture(f.id, patch, key + f.id);
    body = (
      <>
        <div className="row">
          <span className="lbl">Colour</span>
          <input type="range" min={2200} max={6500} step={100} value={f.kelvin} onChange={(e) => upd({ kelvin: +e.target.value }, 'k')} />
          <span className="chip">{f.kelvin} K</span>
        </div>
        <div className="row">
          <span className="lbl">Brightness</span>
          <input type="range" min={0.1} max={3} step={0.05} value={f.intensity} onChange={(e) => upd({ intensity: +e.target.value }, 'i')} />
          <span className="chip">{Math.round(f.intensity * 100)}%</span>
        </div>
        {f.kind === 'pendant' && (
          <div className="row">
            <span className="lbl">Drop</span>
            <input type="range" min={0.3} max={6} step={0.1} value={f.drop ?? 1} onChange={(e) => upd({ drop: +e.target.value }, 'd')} />
            <span className="chip">{(f.drop ?? 1).toFixed(1)} m</span>
          </div>
        )}
        {f.kind === 'picture' && (
          <div className="row">
            <span className="lbl">Width</span>
            <input type="range" min={0.2} max={2} step={0.05} value={f.span ?? 0.6} onChange={(e) => upd({ span: +e.target.value }, 's')} />
            <span className="chip">{Math.round((f.span ?? 0.6) * 100)} cm</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="inspector panel" onKeyDown={(e) => e.stopPropagation()}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted small" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>{sel.type === 'painting' ? 'Artwork' : title}</span>
        <button className="btn ghost" onClick={close} title="Close (Esc)"><Icon name="close" /></button>
      </div>
      {body}
      <div className="row">
        <button
          className="btn"
          onClick={() => {
            const ui = useUI.getState();
            if (sel.type === 'piece') {
              // Copy style: switch to the Paint tool loaded with this piece's look.
              const p = doc.pieces.find((x) => x.id === sel.id);
              if (p) ui.set({ tool: { t: 'paint' }, paintMat: p.mat, paintColor: p.color, selection: null });
              ui.toast('Paint tool ready: click pieces to give them this style.');
              return;
            }
            pickTool(sel);
            // Moving a painting: take it off the wall and carry it.
            if (sel.type === 'painting') useGallery.getState().remove([sel]);
            ui.set({ selection: null });
          }}
          title={sel.type === 'painting' ? 'Take it down and hang it somewhere else' : sel.type === 'piece' ? 'Paint other pieces in this style' : 'Place more lights like this one'}
        >
          <Icon name="pick" /> {sel.type === 'painting' ? 'Move' : 'Copy style'}
        </button>
        <button className="btn danger" onClick={() => eraseItems([sel])} title="Delete (Del)"><Icon name="erase" /> Delete</button>
      </div>
    </div>
  );
}
