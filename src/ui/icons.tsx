import type { ReactElement } from 'react';

// Small line icons, 24 × 24, drawn with the current text colour.

const paths: Record<string, ReactElement> = {
  select: <path d="M6 4l12 7-5.5 1.5L15 18l-2 1-2.5-5.5L6 17z" />,
  erase: <><path d="M4 16l8-8 6 6-5 5H8z" /><path d="M10 19h10" /></>,
  paint: <><path d="M5 5h11v5H5z" /><path d="M16 7h3v5h-8v3" /><path d="M10 15h2v5h-2z" /></>,
  pick: <><path d="M14 4l6 6-2 2-6-6z" /><path d="M13 7l-8 8v4h4l8-8" /></>,
  floor: <path d="M3 14l9-5 9 5-9 5z" />,
  floorSmall: <><path d="M3 14l9-5 9 5-9 5z" /><path d="M7.5 11.5l9 5M16.5 11.5l-9 5" /></>,
  ceiling: <><path d="M3 9l9-5 9 5-9 5z" /><path d="M6 13v5M18 13v5M12 16v4" strokeDasharray="1.5 2" /></>,
  wall: <path d="M5 7l9-3v13l-9 3z" />,
  wallHalf: <><path d="M5 12l9-3v8l-9 3z" /><path d="M5 7l9-3" strokeDasharray="1.5 2" /></>,
  wallNarrow: <path d="M8 6l5-2v13l-5 2z" />,
  door: <><path d="M5 7l9-3v13l-9 3z" /><path d="M8 19v-7l3-1v7" /></>,
  window: <><path d="M5 7l9-3v13l-9 3z" /><path d="M7.5 10l4-1.3v4.5l-4 1.3z" /></>,
  glass: <><path d="M5 7l9-3v13l-9 3z" /><path d="M7 15l4-6M9 16l3-4.5" opacity=".6" /></>,
  railing: <><path d="M3 10l14-4M3 17l14-4" /><path d="M5 9.5v7M10 8v7M15 6.6v7" /></>,
  stairs: <path d="M4 19h4v-4h4v-4h4V7h4" />,
  ramp: <path d="M4 19h16V7z" />,
  plinth: <><path d="M7 9l5-2.5L17 9v9l-5 2.5L7 18z" /><path d="M7 9l5 2.5L17 9M12 11.5v9" /></>,
  bench: <><path d="M3 12l12-4 6 2-12 4z" /><path d="M5 12.5V17M13 10v4.5M19 10.5V15" /></>,
  sofa: <><path d="M4 11h16v5H4z" /><path d="M6 11V8h12v3M4 16v2M20 16v2" /></>,
  vitrine: <><path d="M5 13h14v7H5z" /><path d="M6 13V5h12v8" opacity=".7" /><path d="M10 9h4v4h-4z" /></>,
  desk: <><path d="M3 9h18v3H3z" /><path d="M5 12v8h14v-8" /></>,
  plant: <><path d="M8 15h8l-1 6H9z" /><path d="M12 15V9" /><path d="M12 10c-4 0-5-3-5-5 3 0 5 2 5 5zM12 12c3 0 5-2 5-5-3 0-5 2-5 5z" /></>,
  hedge: <><path d="M4 15h16v5H4z" /><path d="M4 15c0-4 2-6 4-6s2 1 4 1 2-2 4-2 4 3 4 7" /></>,
  tree: <><circle cx="12" cy="9" r="6" /><path d="M12 15v6" /></>,
  pine: <><path d="M12 3l6 9h-3l4 6H5l4-6H6z" /><path d="M12 18v3" /></>,
  column: <><ellipse cx="12" cy="6" rx="4" ry="1.6" /><path d="M8 6v12M16 6v12" /><ellipse cx="12" cy="18" rx="4" ry="1.6" /></>,
  downlight: <><path d="M5 5h14" /><path d="M9 5v2h6V5" /><path d="M9 7l-3 12M15 7l3 12" opacity=".55" /></>,
  panel: <><path d="M4 5h16" /><path d="M6 5v2h12V5" /><path d="M7 9l-2 9M12 9v9M17 9l2 9" opacity=".55" /></>,
  pendant: <><path d="M12 3v7" /><path d="M8 14l1.5-4h5L16 14z" /><path d="M9 17l-1.5 3M15 17l1.5 3M12 17v3" opacity=".55" /></>,
  sconce: <><path d="M6 4v16" /><path d="M6 12h3" /><path d="M9 9h5v6H9z" /><path d="M11.5 3v4M11.5 17v4" opacity=".55" /></>,
  picture: <><path d="M5 10h14v10H5z" /><path d="M8 6h8M12 6v2" /><path d="M9 7.5l-2 3M15 7.5l2 3" opacity=".55" /></>,
  strip: <><path d="M3 6h18" strokeWidth="3" /><path d="M6 9l-1 9M12 9v9M18 9l1 9" opacity=".55" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>,
  moon: <path d="M18 14.5A7 7 0 1 1 9.5 6a5.5 5.5 0 0 0 8.5 8.5z" />,
  play: <path d="M8 5l11 7-11 7z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  undo: <path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h3" />,
  folder: <path d="M3 7h6l2 2h10v10H3z" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  upload: <path d="M12 20V9M7 14l5-5 5 5M5 4h14" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  walk: <><circle cx="13" cy="4.5" r="1.8" /><path d="M10 21l2-6 3 3v3M12 15l-1-5 4 2 2 3M11 10l-3 2v3" /></>,
  build: <><path d="M4 20l6-6M14 4l6 6-4 4-6-6z" /><path d="M10 8l-2 2" /></>,
  image: <><path d="M4 5h16v14H4z" /><path d="M4 16l5-5 4 4 3-3 4 4" /><circle cx="15" cy="9" r="1.5" /></>,
  link: <path d="M10 14l4-4M9 7l2-2a4 4 0 0 1 6 6l-2 2M15 17l-2 2a4 4 0 0 1-6-6l2-2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
  sound: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></>,
  camera: <><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z" /><circle cx="12" cy="13" r="3.3" /></>,
  grid: <><path d="M4 4h16v16H4z" /><path d="M9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" opacity=".6" /></>,
  tour: <><path d="M5 19c3-1 4-4 7-4s4 3 7 4" /><circle cx="12" cy="8" r="3" /><path d="M12 11v4" /></>,
  prev: <path d="M14.5 6l-6 6 6 6" />,
  next: <path d="M9.5 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v4.5M12 17.5h.01" /></>,
  spawn: <><circle cx="12" cy="9" r="3" /><path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z" /></>,
};

export function Icon({ name, size }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? paths.info}
    </svg>
  );
}
