import { StrictMode } from 'react';
import { installAudio } from './audio/engine';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installInput } from './controls/input';
import './state/structure';
import { startPersistence } from './state/persist';
import { startPWA } from './pwa';
import { startDesktop } from './desktop';
// Interface: DM Sans. Display and wordmark: Syne. Latin and Latin Extended
// only, which covers accented artwork titles while keeping the offline cache small.
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-ext-400.css';
import '@fontsource/dm-sans/latin-400-italic.css';
import '@fontsource/dm-sans/latin-ext-400-italic.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-ext-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-ext-600.css';
import '@fontsource/syne/latin-600.css';
import '@fontsource/syne/latin-ext-600.css';
import '@fontsource/syne/latin-700.css';
import '@fontsource/syne/latin-ext-700.css';
import './ui/styles.css';

startDesktop();
installInput();
installAudio();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void startPersistence();
startPWA();

if (import.meta.env.DEV) {
  // Handles for debugging in the console (dev builds only).
  void Promise.all([import('./controls/Player'), import('./state/gallery'), import('./state/ui'), import('./state/persist'), import('./presets/galleries'), import('./presets/validate'), import('./audio/engine'), import('./audio/sfx')]).then(([P, G, U, S, PR, V, AE, AS]) => {
    (window as unknown as { __app: unknown }).__app = {
      teleport: P.teleport, player: P.player, gallery: G.useGallery, ui: U.useUI,
      openDoc: S.openDoc, presets: PR, validate: V.validateDoc, engine: AE, sfx: AS,
      /** Open a preset and stand somewhere in it (for screenshots). */
      async show(fn: keyof typeof PR, pos: [number, number, number], yaw: number, pitch: number, walk: boolean) {
        U.useUI.getState().setMode(walk ? 'walk' : 'build');
        U.useUI.getState().set({ walkHintDismissed: true, selection: null });
        S.openDoc((PR[fn] as () => import('./core/types').GalleryDoc)());
        await new Promise((r) => setTimeout(r, 7000));
        P.teleport(pos, yaw, pitch, walk);
        await new Promise((r) => setTimeout(r, 2500));
      },
    };
  });
}
