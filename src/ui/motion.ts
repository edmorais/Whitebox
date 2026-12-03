import { createContext, useContext, useEffect, useRef, useState } from 'react';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Keep something mounted while it animates out. Returns whether to render it
 * and whether it is on its way out (add a `closing` class for the exit animation).
 */
export function usePresence(open: boolean, ms = 150): { mounted: boolean; closing: boolean } {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return; }
    if (!mounted) return;
    if (reduced()) { setMounted(false); return; }
    const t = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(t);
  }, [open, mounted, ms]);
  return { mounted: open || mounted, closing: !open && mounted };
}

/**
 * Like usePresence for a value: while `value` goes back to `empty`, keep
 * returning the last real value for `ms`, with `closing` set.
 */
export function useLinger<T>(value: T, empty: T, ms = 160): { value: T; closing: boolean } {
  const last = useRef(value);
  if (value !== empty) last.current = value;
  const { mounted, closing } = usePresence(value !== empty, ms);
  return { value: mounted ? last.current : empty, closing };
}

/** Set by the app shell while a dialog or drawer plays its exit animation. */
export const ClosingContext = createContext(false);
export const useClosing = () => useContext(ClosingContext);
