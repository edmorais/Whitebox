import { registerSW } from 'virtual:pwa-register';
import { useUI } from './state/ui';
import { isDesktop } from './desktop';

// Service worker and install support. The app works offline once loaded:
// the shell is precached, and artwork images are cached as you view them.

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPrompt | null = null;
let update: ((reload?: boolean) => Promise<void>) | null = null;

export function startPWA() {
  // The desktop app ships its files itself, so it needs no service worker.
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || isDesktop) return;
  update = registerSW({
    onNeedRefresh() {
      useUI.getState().set({ updateReady: true });
    },
    onOfflineReady() {
      useUI.getState().toast('Whitebox is ready to work offline.');
    },
  });
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    useUI.getState().set({ installable: true });
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    useUI.getState().set({ installable: false });
    useUI.getState().toast('Whitebox is installed.');
  });
}

/** Show the browser's install dialog. */
export async function installApp() {
  if (!deferred) return;
  await deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  useUI.getState().set({ installable: false });
}

/** Switch to the waiting new version (saves first, then reloads). */
export async function applyUpdate(save: () => Promise<void>) {
  await save();
  await update?.(true);
}
