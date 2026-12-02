import * as THREE from 'three';

/**
 * Sun direction for an hour of the day. The sun rises in the east (+X) at 6:00,
 * peaks in the south (−Z) at noon and sets in the west at 18:00.
 */
export function sunDirection(hour: number, maxElevationDeg = 62): THREE.Vector3 {
  const a = ((hour - 6) / 12) * Math.PI;
  const elev = Math.sin(a) * THREE.MathUtils.degToRad(maxElevationDeg);
  const az = a;
  return new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), -Math.sin(az) * Math.cos(elev)).normalize();
}

/** Moon roughly opposite the sun. */
export function moonDirection(hour: number): THREE.Vector3 {
  const d = sunDirection((hour + 12) % 24, 50);
  return d;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 1 in full daylight, 0 at night, smooth through dusk. */
export function dayFactor(sun: THREE.Vector3): number {
  return smooth(-0.16, 0.2, sun.y);
}

/** Warm tint near the horizon. */
export function sunColor(sun: THREE.Vector3): THREE.Color {
  const t = smooth(-0.02, 0.45, sun.y);
  return new THREE.Color().setRGB(1, 0.58 + 0.38 * t, 0.32 + 0.6 * t);
}

/** Fog / horizon colour. */
export function horizonColor(sun: THREE.Vector3, haze: THREE.Color): THREE.Color {
  const day = dayFactor(sun);
  const dusk = smooth(-0.12, 0.05, sun.y) * (1 - smooth(0.05, 0.3, sun.y));
  const c = new THREE.Color('#0a0f1c').lerp(haze, day);
  c.lerp(new THREE.Color('#d98e62'), dusk * 0.55);
  return c;
}

/** Shared, mutable sky state other systems read every frame. */
export const skyState = {
  sun: new THREE.Vector3(0, 1, 0),
  day: 1,
  night: 0,
};
