import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installInput } from './controls/input';
import './state/structure';
import { startPersistence } from './state/persist';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/fraunces/500.css';
import './ui/styles.css';

installInput();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void startPersistence();

if (import.meta.env.DEV) {
  // Handles for debugging in the console (dev builds only).
  void Promise.all([import('./controls/Player'), import('./state/gallery'), import('./state/ui')]).then(([P, G, U]) => {
    (window as unknown as { __app: unknown }).__app = { teleport: P.teleport, player: P.player, gallery: G.useGallery, ui: U.useUI };
  });
}
