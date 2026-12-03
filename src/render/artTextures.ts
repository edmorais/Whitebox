import { useEffect, useState } from 'react';
import * as THREE from 'three';

// Shared, reference-counted textures for artworks. A texture is disposed a
// little while after the last painting using it stops needing it.

interface Entry { tex: THREE.Texture | null; refs: number; promise: Promise<THREE.Texture | null>; timer?: number; failed?: boolean }

const entries = new Map<string, Entry>();
const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');
let maxAniso = 8;
export function setMaxAnisotropy(n: number) { maxAniso = n; }

// Throttle concurrent image downloads so a big gallery does not flood the CDN.
let active = 0;
const queue: (() => void)[] = [];
const MAX_ACTIVE = 4;
function schedule<T>(job: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++;
      job().then(resolve, reject).finally(() => {
        active--;
        queue.shift()?.();
      });
    };
    if (active < MAX_ACTIVE) run();
    else queue.push(run);
  });
}

function acquire(url: string): Entry {
  let e = entries.get(url);
  if (e) {
    e.refs++;
    if (e.timer) { clearTimeout(e.timer); e.timer = undefined; }
    return e;
  }
  const entry: Entry = { tex: null, refs: 1, promise: Promise.resolve(null) };
  entry.promise = schedule(
    () =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(
          // thumb.wikimedia.org can refuse thumbnail paths that upload.wikimedia.org serves;
          // galleries saved earlier still carry the old host.
          url.replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/'),
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = maxAniso;
            t.generateMipmaps = true;
            t.minFilter = THREE.LinearMipmapLinearFilter;
            entry.tex = t;
            resolve(t);
          },
          undefined,
          () => {
            entry.failed = true;
            resolve(null);
          },
        );
      }),
  );
  entries.set(url, entry);
  return entry;
}

function release(url: string) {
  const e = entries.get(url);
  if (!e) return;
  e.refs--;
  if (e.refs <= 0) {
    e.timer = window.setTimeout(() => {
      if (e.refs > 0) return;
      e.tex?.dispose();
      entries.delete(url);
    }, 15000);
  }
}

/** Texture for a URL (null while loading or if it failed). */
export function useArtTexture(url: string | null): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(() => (url ? entries.get(url)?.tex ?? null : null));
  useEffect(() => {
    if (!url) { setTex(null); return; }
    const e = acquire(url);
    let live = true;
    if (e.tex) setTex(e.tex);
    else e.promise.then((t) => { if (live) setTex(t); });
    return () => {
      live = false;
      release(url);
    };
  }, [url]);
  return tex;
}
