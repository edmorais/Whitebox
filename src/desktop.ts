// The Windows desktop app (Tauri). The page is the same as on the web; this
// only covers what a browser would otherwise do for it.

type Internals = { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };

export const tauri = (window as unknown as { __TAURI_INTERNALS__?: Internals }).__TAURI_INTERNALS__;
export const isDesktop = !!tauri;

/** Open web links (Commons, Wikidata) in the system browser, not in the app window. */
export function startDesktop() {
  if (!tauri) return;
  document.documentElement.classList.add('desktop');
  addEventListener('click', (e) => {
    const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.hasAttribute('download') || !/^https?:/.test(a.href)) return;
    e.preventDefault();
    void tauri.invoke('plugin:opener|open_url', { url: a.href });
  }, true);
}
