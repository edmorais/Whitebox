import { useState } from 'react';
import { useUI } from '../state/ui';

const KEY = 'whitebox:welcomed';

function seen() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** A short introduction, shown once per browser. */
export function Welcome() {
  const [open, setOpen] = useState(() => !seen());
  if (!open) return null;
  const close = (then?: () => void) => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable: it shows again next time */
    }
    setOpen(false);
    then?.();
  };
  return (
    <div className="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="welcome panel" role="dialog" aria-label="Welcome">
        <h1>Welcome to <b>Whitebox</b></h1>
        <p>Build a gallery on a 120 m grid, hang real paintings from Wikimedia Commons, then walk through it.</p>
        <ol>
          <li><span className="n">1</span><div><b>Build</b><span>Pick a part in the toolbar and click, or drag for a row. Shift-drag draws a whole room. Right-drag to look, WASD to fly.</span></div></li>
          <li><span className="n">2</span><div><b>Hang art</b><span>Press P to search paintings. They hang at their real size when Wikidata knows it.</span></div></li>
          <li><span className="n">3</span><div><b>Light and visit</b><span>Add lights from the Lights tab, set the time of day, then press Tab to walk.</span></div></li>
        </ol>
        <div className="actions">
          <button className="btn" onClick={() => close(() => useUI.getState().set({ panel: 'help' }))}>All controls</button>
          <button className="btn" onClick={() => close(() => useUI.getState().set({ panel: 'slots', galleriesTab: 'presets' }))}>Visit a preset gallery</button>
          <button className="btn primary" onClick={() => close()}>Start</button>
        </div>
        <p className="byline">Made by Eduardo Morais and Claude</p>
      </div>
    </div>
  );
}
