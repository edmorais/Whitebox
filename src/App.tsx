import { Canvas, useFrame } from '@react-three/fiber';
import { tourControls } from './world/TourController';
import { PhotoMode, takePhoto } from './ui/PhotoMode';
import { uiOpen } from './audio/sfx';
import { Suspense, useEffect } from 'react';
import * as THREE from 'three';
import { Input } from './controls/input';
import { useGallery } from './state/gallery';
import { saveNow } from './state/persist';
import { applyUpdate } from './pwa';
import { useUI } from './state/ui';
import { ArtBrowser } from './ui/ArtBrowser';
import { CreditsDialog, HelpDialog, SlotsDialog } from './ui/Dialogs';
import { Crosshair, Plaque, Preparing, TitleCard, Toasts, TouchStick, TourButton, TourPanel, WalkHint } from './ui/Hud';
import { ClosingContext, useLinger, usePresence as usePresenceFlag } from './ui/motion';
import { Inspector } from './ui/Inspector';
import { Toolbar } from './ui/Toolbar';
import { Welcome } from './ui/Welcome';
import { TopBar } from './ui/TopBar';
import { HOTBAR } from './world/Build';
import { Scene } from './world/Scene';

/** Per-frame actions that work in every mode: switching mode, panels, the clock. */
function GlobalActions() {
  useFrame((_, dt) => {
    const ui = useUI.getState();
    if (Input.typing) return;
    if (Input.b.mode.pressed && !ui.viewOnly) ui.setMode(ui.mode === 'build' ? 'walk' : 'build');
    if (Input.b.help.pressed) ui.set({ panel: ui.panel === 'help' ? 'none' : 'help' });
    if (Input.b.art.pressed && ui.mode === 'build' && !ui.viewOnly) ui.set({ panel: ui.panel === 'art' ? 'none' : 'art' });
    if (Input.b.escape.pressed && ui.panel !== 'none') ui.set({ panel: 'none' });
    // Photo mode: C toggles it, Enter takes the picture, Esc leaves.
    if (Input.b.photo.pressed && ui.panel === 'none') ui.set({ photo: !ui.photo, photoShot: null, photoFocus: null });
    else if (ui.photo && Input.b.escape.pressed && ui.panel === 'none') {
      if (ui.photoShot) ui.set({ photoShot: null });
      else ui.set({ photo: false, photoFocus: null });
    }
    if (ui.photo && Input.b.shutter.pressed && !ui.photoShot) takePhoto();
    // Guided tour: T starts or ends it, Q and E step back and on, Space pauses.
    if (!ui.photo && ui.panel === 'none' && Input.b.tour.pressed) { if (ui.tour) tourControls.stop(); else tourControls.start(); }
    if (ui.tour) {
      if (Input.b.tourNext.pressed) tourControls.step(1);
      if (Input.b.tourPrev.pressed) tourControls.step(-1);
      if (Input.b.jump.pressed) tourControls.togglePlay();
      if (Input.b.escape.pressed && ui.panel === 'none') tourControls.stop();
    }
    if (ui.timeFlow) {
      const g = useGallery.getState();
      g.setTime((g.doc.time + dt * ui.timeFlow) % 24, false);
    }
  });
  return null;
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const g = useGallery.getState();
      const ui = useUI.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) g.redo(); else g.undo(); return; }
      if (mod && e.code === 'KeyY') { e.preventDefault(); g.redo(); return; }
      if (mod && e.code === 'KeyS') {
        e.preventDefault();
        void saveNow().then(() => ui.toast('Saved in this browser.'));
        return;
      }
      if (!mod && !e.altKey && ui.mode === 'build' && !ui.viewOnly && /^Digit\d$/.test(e.code)) {
        const n = Number(e.code.slice(5));
        const tool = HOTBAR[(n + 9) % 10];
        if (tool) ui.setTool(tool);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

export default function App() {
  const mode = useUI((s) => s.mode);
  const panel = useUI((s) => s.panel);
  const viewOnly = useUI((s) => s.viewOnly);
  const preparing = useUI((s) => s.preparing);
  const updateReady = useUI((s) => s.updateReady);
  const photo = useUI((s) => s.photo);
  useShortcuts();
  const building = mode === 'build' && !viewOnly;
  // Dialogs and the art drawer stay mounted briefly so they can animate out.
  const dialog = useLinger(panel === 'slots' || panel === 'help' || panel === 'credits' ? panel : 'none', 'none', 170);
  const drawer = usePresenceFlag(building && panel === 'art');
  useEffect(() => { if (panel !== 'none') uiOpen(); }, [panel]);
  return (
    <div className="app">
      <Canvas
        frameloop={preparing ? 'never' : 'always'}
        shadows
        camera={{ fov: 65, near: 0.05, far: 6000, position: [0, 14, 36] }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.AgXToneMapping;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <Suspense fallback={null}>
          <Scene />
          <GlobalActions />
        </Suspense>
      </Canvas>
      <div className={`overlay ${photo ? 'in-photo' : ''}`}>
        <TopBar />
        {building && <Toolbar />}
        {drawer.mounted && (
          <ClosingContext.Provider value={drawer.closing}>
            <ArtBrowser />
          </ClosingContext.Provider>
        )}
        {building && panel !== 'art' && <Inspector />}
        <Crosshair />
        <WalkHint />
        {mode === 'walk' && <Plaque />}
        <TitleCard />
        <TourButton />
        <TourPanel />
        {viewOnly && <TouchStick />}
        {preparing && <Preparing />}
        {!preparing && !viewOnly && <Welcome />}
        {updateReady && (
          <div className="update panel" role="status">
            A new version of Whitebox is ready.
            <button className="btn primary mini" onClick={() => void applyUpdate(saveNow)}>Reload</button>
            <button className="btn ghost mini" onClick={() => useUI.getState().set({ updateReady: false })}>Later</button>
          </div>
        )}
        {photo && <PhotoMode />}
        <Toasts />
        <ClosingContext.Provider value={dialog.closing}>
          {dialog.value === 'slots' && <SlotsDialog />}
          {dialog.value === 'help' && <HelpDialog />}
          {dialog.value === 'credits' && <CreditsDialog />}
        </ClosingContext.Provider>
      </div>
    </div>
  );
}
