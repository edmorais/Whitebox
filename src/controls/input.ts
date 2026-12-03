// One input module: keyboard, mouse, gamepad and touch all fill the same
// action state once per frame. Game code reads actions, never raw keys.

export type Device = 'keyboard' | 'mouse' | 'gamepad' | 'touch';

interface Btn { down: boolean; pressed: boolean; released: boolean }
const btn = (): Btn => ({ down: false, pressed: false, released: false });

const BIND = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyX'],
  down: ['KeyZ'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  rotate: ['KeyR'],
  erase: ['Delete'],
  pick: ['KeyF'],
  levelUp: ['PageUp', 'BracketRight'],
  levelDown: ['PageDown', 'BracketLeft'],
  mode: ['Tab', 'KeyV'],
  escape: ['Escape'],
  grid: ['KeyG'],
  art: ['KeyP'],
  help: ['KeyH', 'F1'],
  photo: ['KeyC'],
  shutter: ['Enter', 'NumpadEnter'],
  tour: ['KeyT'],
  tourNext: ['KeyE'],
  tourPrev: ['KeyQ'],
} as const;

/** Standard gamepad mapping. */
const PAD: Partial<Record<keyof typeof BIND | 'place' | 'toolPrev' | 'toolNext' | 'undo', number[]>> = {
  place: [0],
  jump: [0],
  erase: [1],
  rotate: [2],
  mode: [3],
  toolPrev: [4],
  toolNext: [5],
  undo: [8],
  help: [9],
  levelUp: [12],
  levelDown: [13],
};

type Action = keyof typeof BIND | 'place' | 'toolPrev' | 'toolNext' | 'undo';
const ACTIONS: Action[] = [...(Object.keys(BIND) as (keyof typeof BIND)[]), 'place', 'toolPrev', 'toolNext', 'undo'];

const held = new Set<string>();
const edge = new Set<string>();
let padPrev: Partial<Record<Action, boolean>> = {};
const listeners = new Set<(d: Device) => void>();

export const Input = {
  /** −1..1, x = strafe right, y = forward. */
  move: { x: 0, y: 0 },
  /** Look deltas this frame, in radians. */
  look: { yaw: 0, pitch: 0 },
  /** Fly up/down, −1..1. */
  lift: 0,
  /** Wheel steps this frame. */
  wheel: 0,
  b: Object.fromEntries(ACTIONS.map((a) => [a, btn()])) as Record<Action, Btn>,
  device: (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches ? 'touch' : 'mouse') as Device,
  ctrl: false,
  shift: false,
  /** Typing in a text field: game keys are ignored. */
  typing: false,
  /** Mouse look while the right button is held (build mode). */
  dragLook: false,
  /** Walk mode: the left button looks around too (drag), as well as capturing the mouse. */
  leftLook: false,
  touchActive: false,
  onDevice(f: (d: Device) => void) {
    listeners.add(f);
    return () => { listeners.delete(f); };
  },
};

// accumulated raw deltas (pixels) between frames
let mouseDX = 0, mouseDY = 0, touchDX = 0, touchDY = 0, wheelAcc = 0;

function setDevice(d: Device) {
  if (Input.device === d) return;
  Input.device = d;
  listeners.forEach((f) => f(d));
}

function isTextTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function clearAll() {
  held.clear();
  edge.clear();
  mouseDX = mouseDY = touchDX = touchDY = wheelAcc = 0;
  stick.active = false;
  stick.x = stick.y = 0;
  Input.dragLook = false;
}

export function installInput() {
  addEventListener('keydown', (e) => {
    if (isTextTarget(e.target)) { Input.typing = true; return; }
    Input.typing = false;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'PageUp', 'PageDown', 'F1'].includes(e.code)) e.preventDefault();
    if (!e.repeat) edge.add(e.code);
    held.add(e.code);
    Input.ctrl = e.ctrlKey || e.metaKey;
    Input.shift = e.shiftKey;
    setDevice('keyboard');
  });
  addEventListener('keyup', (e) => {
    held.delete(e.code);
    Input.ctrl = e.ctrlKey || e.metaKey;
    Input.shift = e.shiftKey;
  });
  addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement || Input.dragLook) {
      mouseDX += e.movementX;
      mouseDY += e.movementY;
    }
    Input.shift = e.shiftKey;
    Input.ctrl = e.ctrlKey || e.metaKey;
  });
  addEventListener('mouseup', (e) => { if (e.button === 2 || e.button === 0) Input.dragLook = false; });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') { setDevice('touch'); Input.touchActive = true; }
    else if (e.pointerType === 'mouse') setDevice('mouse');
  }, { capture: true, passive: true });
  addEventListener('gamepadconnected', () => setDevice('gamepad'));
}

/** Hook the canvas: right-drag look, wheel, and the touch stick / look drag. */
const bound = new WeakSet<HTMLElement>();
export function bindCanvas(cv: HTMLElement) {
  if (bound.has(cv)) return;
  bound.add(cv);
  cv.style.touchAction = 'none';
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && Input.leftLook))) {
      Input.dragLook = true;
      try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    if (e.pointerType === 'touch') touchDown(e);
  });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') touchMove(e); });
  const end = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 0)) Input.dragLook = false;
    if (e.pointerType === 'touch') touchEnd(e);
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelAcc += Math.sign(e.deltaY);
  }, { passive: false });
}

// --- touch: left thumb is a floating stick, any other finger drags to look
export const stick = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
let lookTouch: { id: number; x: number; y: number } | null = null;
const stickListeners = new Set<() => void>();
export const onStick = (f: () => void) => { stickListeners.add(f); return () => { stickListeners.delete(f); }; };

function touchDown(e: PointerEvent) {
  if (!stick.active && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3) {
    Object.assign(stick, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    stickListeners.forEach((f) => f());
  } else if (!lookTouch) {
    lookTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
}
function touchMove(e: PointerEvent) {
  if (stick.active && e.pointerId === stick.id) {
    const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, R = 56;
    const l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / R);
    stick.x = (dx / l) * k;
    stick.y = (dy / l) * k;
    stickListeners.forEach((f) => f());
  } else if (lookTouch && e.pointerId === lookTouch.id) {
    touchDX += e.clientX - lookTouch.x;
    touchDY += e.clientY - lookTouch.y;
    lookTouch.x = e.clientX;
    lookTouch.y = e.clientY;
  }
}
function touchEnd(e: PointerEvent) {
  if (stick.active && e.pointerId === stick.id) {
    stick.active = false;
    stick.x = stick.y = 0;
    stickListeners.forEach((f) => f());
  }
  if (lookTouch && e.pointerId === lookTouch.id) lookTouch = null;
}

function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    let x = p.axes[0] || 0, y = p.axes[1] || 0;
    const m = Math.hypot(x, y), dz = 0.15;
    if (m < dz) x = y = 0;
    else { const k = (m - dz) / (1 - dz) / m; x *= k; y *= k; }
    let rx = p.axes[2] || 0, ry = p.axes[3] || 0;
    const rm = Math.hypot(rx, ry);
    if (rm < 0.2) rx = ry = 0;
    else { const k = (rm - 0.2) / 0.8 / rm; rx *= k; ry *= k; }
    const val = (i: number) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    const lt = val(6), rt = val(7);
    const btns: Partial<Record<Action, boolean>> = {};
    for (const [name, ids] of Object.entries(PAD)) btns[name as Action] = ids!.some((i) => p.buttons[i]?.pressed);
    btns.run = !!p.buttons[10]?.pressed;
    const active = m > 0.3 || rm > 0.3 || lt > 0.2 || rt > 0.2 || Object.values(btns).some(Boolean);
    if (active) setDevice('gamepad');
    return { x, y, rx, ry, lift: (rt > 0.1 ? rt : 0) - (lt > 0.1 ? lt : 0), btns };
  }
  return null;
}

const MOUSE_RAD = 0.0024;
const TOUCH_RAD = 0.0055;
const PAD_RAD = 2.6;

/** Call once per frame before game logic. */
export function updateInput(dt: number) {
  const has = (a: keyof typeof BIND) => !Input.typing && BIND[a].some((c) => held.has(c));
  const pressedKey = (a: keyof typeof BIND) => !Input.typing && BIND[a].some((c) => edge.has(c));
  let mx = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
  let my = (has('forward') ? 1 : 0) - (has('back') ? 1 : 0);
  // Ctrl+Z is undo, so Ctrl suspends up/down.
  let lift = Input.ctrl ? 0 : (has('up') ? 1 : 0) - (has('down') ? 1 : 0);
  const pad = readPad();
  let yaw = -mouseDX * MOUSE_RAD - touchDX * TOUCH_RAD;
  let pitch = -mouseDY * MOUSE_RAD - touchDY * TOUCH_RAD;
  if (pad) {
    if (pad.x || pad.y) { mx = pad.x; my = -pad.y; }
    yaw -= pad.rx * PAD_RAD * dt;
    pitch -= pad.ry * PAD_RAD * dt;
    if (pad.lift) lift = pad.lift;
  }
  if (stick.active) { mx = stick.x; my = -stick.y; }
  const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  Input.move.x = mx;
  Input.move.y = my;
  Input.look.yaw = yaw;
  Input.look.pitch = pitch;
  Input.lift = lift;
  Input.wheel = wheelAcc;
  mouseDX = mouseDY = touchDX = touchDY = wheelAcc = 0;

  for (const a of ACTIONS) {
    let down = a in BIND ? has(a as keyof typeof BIND) : false;
    let pressed = a in BIND ? pressedKey(a as keyof typeof BIND) : false;
    if (pad && pad.btns[a]) { down = true; pressed ||= !padPrev[a]; }
    const s = Input.b[a];
    s.released = s.down && !down;
    s.pressed = pressed;
    s.down = down;
  }
  padPrev = pad ? pad.btns : {};
  edge.clear();
}
