import './hallway.css';
import { createParty } from '../audio/party';
import { site } from '../content/site';
import { createPulse } from '../pulse/pulse';
import type { ScreenRect, World } from '../world/types';
import stills from './stills.json';
import { isSlowDevice, markSlowDevice } from '../world/slow';

// The hallway at / and /party. The page opens on near-black with the
// name, tagline and links; the 3D hallway loads at once and fades up from
// black: light under the party door, its glowing sign, and the light switch
// under its lamp. Flip it (sound starts, muffled): the bulb flickers once and
// dies, and the flashlight comes on. The bass gets louder and clearer near the
// party door. The party door drops the full mix on a beat and walks into the
// club in the same page, so the music never stops; the address becomes /party.
// The simple door opens on a calm light that fills the screen and becomes
// /clean. Without WebGL, if loading fails, or with data saver on, still
// renders of the 3D hallway stand in, with the same switch and doors.
// ?nowebgl forces the stills.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hall = $('hall');
const hint = $('hint');
const paint = $('paint');
const switchButton = $<HTMLButtonElement>('switch');
const partyDoor = $<HTMLButtonElement>('dParty');
const simpleDoor = $<HTMLButtonElement>('dSimple');
const portfolio = $<HTMLAnchorElement>('portfolio');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const params = new URLSearchParams(location.search);
/** Phones held upright get the stacked doors instead of the 3D hallway (see useStack). */
const stacked = matchMedia('(max-width: 600px) and (orientation: portrait)').matches;

const party = createParty();
const pulse = createPulse(118);
const firstMix = site.sections[0].mix;
/** /party#stack and the like: the section to open on. */
const startSection = Math.max(0, site.sections.findIndex((section) => `#${section.id}` === location.hash));

let near = 0;
let armed = false;
let touch = false;
/** The switch was flipped from the keyboard (or a screen reader), so focus may follow on to the doors. */
let flipByKey = false;
/** Where the page is going, once a door is chosen. */
let leaving: 'party' | 'simple' | null = null;
/** 'loading' until the 3D hallway (or its stills) can be shown. */
let mode: 'loading' | 'three' | 'still' | 'stack' = 'loading';
/** The switch was flipped before the hallway was ready: sound is on, the flip plays once it is. */
let flippedEarly = false;
let flipping = false;
let lit = false;

// The club's page code loads when the switch is flipped, not before.
let clubModule: Promise<typeof import('./index')> | null = null;
const loadClub = () => (clubModule ??= import('./index'));

// ---- the 3D hallway: loads with the page; the club behind it waits for the switch ----
let world: World | null = null;
let worldCanvas: HTMLCanvasElement | null = null;

async function start3d() {
  try {
    const [{ createClubWorld }, { loadParams }] = await Promise.all([import('../world/clubWorld'), import('./tuning')]);
    if (leaving) return;
    worldCanvas = Object.assign(document.createElement('canvas'), { className: 'hall-world' });
    worldCanvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(worldCanvas);
    world = createClubWorld(worldCanvas, site.sections.map((section) => section.track), loadParams(), { entrance: true });
    world.resize(innerWidth, innerHeight);
    world.setCompact(matchMedia('(max-width: 899px)').matches);
    world.setTooSlow?.(hallTooSlow);
    await world.entrance!.ready;
    if (leaving) return;
    // One frame drawn before the fade starts, so it fades up on the picture, not on an empty canvas.
    world.render(pulse, 0);
    mode = 'three';
    hall.classList.add('three');
    placeAll();
    requestAnimationFrame(() => worldCanvas?.classList.add('up'));
    wakeHall(FADE_MS);
    ready();
  } catch (error) {
    // No WebGL or the assets failed: still renders of the same hallway.
    console.warn('hallway 3D', error);
    worldCanvas?.remove();
    worldCanvas = null;
    world = null;
    useStills();
  }
}

/**
 * The 3D hallway runs under 15 frames a second even at its lowest quality: the stills of the same
 * hallway take over, switch and doors as they were. The club then starts on its 2D wall. Once the
 * walk through the party door has begun, the club's own check decides instead.
 */
function hallTooSlow(): boolean {
  if (leaving || mode !== 'three' || !world) return false;
  markSlowDevice();
  console.warn('The 3D hallway is too slow on this device: switching to the stills.');
  world.dispose();
  worldCanvas?.remove();
  worldCanvas = null;
  world = null;
  hall.classList.remove('three');
  mode = 'loading';
  useStills();
  return true;
}

/** The hallway is on screen: the hint, /clean fetched ahead, and a flip that came early. */
function ready() {
  hall.classList.add('ready');
  hint.textContent = 'Flip the switch. Sound comes on.';
  hint.classList.add('by-switch');
  placeHint();
  idle();
  const link = Object.assign(document.createElement('link'), { rel: 'prefetch', href: '/clean' });
  document.head.append(link);
  if (flippedEarly) setTimeout(flipNow, calm.matches ? 0 : 900);
}

// ---- before the flip: the hint sits by the switch; after 5 quiet seconds it brightens, once, and stays ----
// Nothing in the picture pulses for attention: a light that swells pushes the wall in and out of bloom.
let idleTimer = 0;
/** Restarts the 5 seconds: on load, and on any tap, click or key before the flip. */
function idle() {
  clearTimeout(idleTimer);
  if (lit || flipping || flippedEarly || leaving || hint.classList.contains('noticed')) return;
  idleTimer = window.setTimeout(() => {
    if (!lit && !flipping && !flippedEarly && !leaving) hint.classList.add('noticed');
  }, 5000);
}

/** Under the switch, centred on it, as wide as the wall between the doors allows (wider on phones, over the dark doors). */
function placeHint() {
  // Phones held upright: the hint sits in the page's own column, under the switch.
  if (stacked) return;
  const s = switchButton.getBoundingClientRect();
  if (!hint.classList.contains('by-switch')) {
    // After the flip the hint goes to the bottom: the button takes its place under the switch.
    if (mode !== 'loading') placePortfolio(s.left + s.width / 2, s.bottom + 14);
    return;
  }
  const gap = partyDoor.getBoundingClientRect().left - simpleDoor.getBoundingClientRect().right;
  const width = Math.min(innerWidth - 32, Math.max(240, gap - 24));
  const left = clamp(s.left + s.width / 2, 16 + width / 2, innerWidth - 16 - width / 2);
  Object.assign(hint.style, { left: `${left}px`, top: `${s.bottom + 12}px`, maxWidth: `${width}px` });
  placePortfolio(left, hint.getBoundingClientRect().bottom + 12);
}

/** The "View portfolio" button, centred at x, its top at y, kept on screen above the bottom hint. */
function placePortfolio(x: number, y: number) {
  const w = portfolio.offsetWidth;
  const left = clamp(x, 16 + w / 2, innerWidth - 16 - w / 2);
  const top = Math.min(y, innerHeight - portfolio.offsetHeight - 72);
  Object.assign(portfolio.style, { left: `${left}px`, top: `${top}px` });
}

function place(button: HTMLElement, r: ScreenRect, min = 0) {
  const w = Math.max(min, r.width);
  const h = Math.max(min, r.height);
  Object.assign(button.style, { left: `${r.left + (r.width - w) / 2}px`, top: `${r.top + (r.height - h) / 2}px`, width: `${w}px`, height: `${h}px` });
}

/** Puts the door and switch buttons over the doors and the switch in the picture. */
function placeAll() {
  if (mode === 'three' && world?.entrance) {
    const rects = world.entrance.doors();
    place(simpleDoor, rects.simple);
    place(partyDoor, rects.party);
    place(switchButton, rects.light, 48);
  } else if (mode === 'still') placeStills();
  placeHint();
}

// ---- stills: the same hallway rendered ahead, for no WebGL, failed loading or data saver ----
type Still = (typeof stills)['desktop'];
let still: Still | null = null;
let stillDark: HTMLImageElement | null = null;
let stillLit: HTMLImageElement | null = null;

function useStills() {
  if (mode === 'still') return;
  const portrait = innerWidth / innerHeight < 0.8;
  still = portrait ? stills.phone : stills.desktop;
  const make = (kind: string) => {
    const img = Object.assign(document.createElement('img'), { className: 'still', alt: '', decoding: 'async', src: `/hall/${still!.name}-${kind}.webp` });
    img.setAttribute('aria-hidden', 'true');
    document.body.prepend(img);
    return img;
  };
  stillLit = make('lit');
  stillDark = make('dark');
  stillDark.addEventListener('load', () => {
    if (mode === 'still') return;
    mode = 'still';
    hall.classList.add('stills');
    placeAll();
    stillDark!.classList.add('up');
    // Here from a 3D hallway that was too slow, after the switch: the lit still, hint as it is.
    if (lit) {
      hall.classList.add('ready');
      stillLit!.classList.add('up');
      return;
    }
    ready();
  }, { once: true });
}

/** Screen rect of a rect given as fractions of the still, with the still covering the window. */
function stillRect([l, t, w, h]: number[]): ScreenRect {
  const s = Math.max(innerWidth / still!.w, innerHeight / still!.h);
  const ox = (innerWidth - still!.w * s) / 2;
  const oy = (innerHeight - still!.h * s) / 2;
  return { left: ox + l * still!.w * s, top: oy + t * still!.h * s, width: w * still!.w * s, height: h * still!.h * s };
}

function placeStills() {
  if (!still) return;
  place(simpleDoor, stillRect(still.simple));
  place(partyDoor, stillRect(still.party));
  place(switchButton, stillRect(still.light), 48);
}

// ---- phones held upright: the switch, then the two doors stacked, as pictures of the same hallway ----
// No 3D here: the page is a column (name, switch, party door, simple door) that fits the screen,
// and the doors are wide crops of each door from the 3D hallway, dark before the switch and lit after.

function useStack() {
  hall.classList.add('stack');
  // The party door shows first here, so it comes first for the keyboard and screen readers too.
  partyDoor.parentElement?.prepend(partyDoor);
  const pictures = (button: HTMLElement, name: string) =>
    ['dark', 'lit'].map((kind) => {
      const img = Object.assign(document.createElement('img'), { className: kind, alt: '', decoding: 'async', src: `/hall/stack-${name}-${kind}.webp` });
      img.setAttribute('aria-hidden', 'true');
      button.prepend(img);
      return img;
    });
  const darks = [pictures(switchButton, 'switch'), pictures(partyDoor, 'party'), pictures(simpleDoor, 'simple')].map(([dark]) => dark);
  // The simple door is the plain way in: it says so.
  const label = Object.assign(document.createElement('span'), { className: 'cap', textContent: 'View portfolio' });
  label.setAttribute('aria-hidden', 'true');
  simpleDoor.append(label);
  simpleDoor.setAttribute('aria-label', 'Keep it simple: view the portfolio');
  void Promise.all(darks.map((img) => img.decode().catch(() => undefined))).then(() => {
    if (mode !== 'loading') return;
    mode = 'stack';
    ready();
  });
}

// ---- the flashlight ----
function torch(x: number, y: number) {
  torchX = x;
  torchY = y;
  const r = partyDoor.getBoundingClientRect();
  const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  near = clamp(1 - d / (innerWidth * 0.4), 0, 1);
  if (lit) {
    const p = paint.getBoundingClientRect();
    const dp = Math.hypot(Math.max(p.left - x, 0, x - p.right), Math.max(p.top - y, 0, y - p.bottom));
    paint.style.setProperty('--glow', String(0.62 + 0.38 * clamp(1 - dp / 200, 0, 1)));
  }
  if (!leaving) party.engine?.setHallway(near);
  world?.entrance?.aim(x, y);
  // The beam follows the pointer: smooth at 60 while it moves (unseen before the switch: no frame then).
  if (lit) wakeHall(250, true);
}

// ---- the switch ----
function lights() {
  if (lit || flipping || flippedEarly) return;
  party.unlock();
  party.engine?.click();
  // Not ready yet: the sound comes on now, the hallway stays dark until it can be shown.
  if (mode === 'loading') {
    flippedEarly = true;
    return;
  }
  flipNow();
}

function flipNow() {
  if (lit || flipping) return;
  flipping = true;
  wakeHall(0, true);
  clearTimeout(idleTimer);
  void loadClub();
  const box = switchButton.getBoundingClientRect();
  let wait = calm.matches ? 0 : 1000;
  if (mode === 'three' && world?.entrance) {
    void world.entrance.openClub();
    world.entrance.flip(calm.matches);
    if (!calm.matches) wait = world.entrance.flipSeconds * 1000;
  } else if (stillLit || mode === 'stack') {
    hall.classList.add('flick');
  }
  setTimeout(() => {
    lit = true;
    hall.classList.remove('flick');
    hall.classList.add('lit');
    stillLit?.classList.add('up');
    torch(box.left + box.width / 2, box.top + box.height * 0.6);
    hint.classList.remove('by-switch', 'noticed');
    hint.removeAttribute('style');
    hint.textContent = stacked ? 'Pick a door.' : 'Bulb’s dead. Take the flashlight and pick a door.';
    // Keyboard only: focus moves on to the doors. After a mouse or touch flip focus stays put, since
    // some browsers (Safari, Firefox) would draw the keyboard ring round a door the script focused.
    if (flipByKey && (document.activeElement === switchButton || document.activeElement === document.body)) simpleDoor.focus({ preventScroll: true });
  }, wait);
}

switchButton.addEventListener('click', (e) => {
  // A click the keyboard made (Enter or Space) has no pointer behind it: detail is 0.
  flipByKey = e.detail === 0;
  lights();
});
hall.addEventListener('pointerdown', (e) => {
  touch = e.pointerType === 'touch';
  if (!lit) idle();
}, true);
addEventListener('keydown', () => {
  if (!lit) idle();
});
hall.addEventListener('pointermove', (e) => torch(e.clientX, e.clientY));
hall.addEventListener('pointerdown', (e) => {
  // A tap on the party door swings the light there instead of jumping it.
  if (lit && !(e.pointerType === 'touch' && e.target === partyDoor)) torch(e.clientX, e.clientY);
});
// Keyboard: the flashlight follows focus.
for (const door of [simpleDoor, partyDoor]) {
  door.addEventListener('focus', () => {
    if (touch || !door.matches(':focus-visible')) return;
    const r = door.getBoundingClientRect();
    torch(r.left + r.width / 2, r.top + r.height * 0.4);
  });
}
partyDoor.addEventListener('click', () => {
  if (!lit) return lights();
  if (armed) return;
  // Touch has no hover: one tap swings the light to the door, the bass swells for half a second, then it opens.
  if (touch) {
    armed = true;
    const r = partyDoor.getBoundingClientRect();
    void swingTorch(r.left + r.width / 2, r.top + r.height * 0.4, calm.matches ? 0 : 280).then(() => {
      party.engine?.swell(0.5);
      setTimeout(() => void enterParty(), 500);
    });
    return;
  }
  void enterParty();
});

/** Moves the flashlight to a point over `ms`, eased. */
let torchX = innerWidth / 2;
let torchY = innerHeight / 2;
function swingTorch(x: number, y: number, ms: number) {
  const fromX = torchX;
  const fromY = torchY;
  const t0 = performance.now();
  return new Promise<void>((resolve) => {
    const step = (now: number) => {
      const k = ms > 0 ? Math.min(1, (now - t0) / ms) : 1;
      const e = k * k * (3 - 2 * k);
      torch(fromX + (x - fromX) * e, fromY + (y - fromY) * e);
      if (k < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}
simpleDoor.addEventListener('click', () => {
  if (mode === 'loading') return;
  enterSimple();
});

// ---- the party door: the drop, and the walk into the club ----
let transition: HTMLStyleElement | null = null;
async function enterParty() {
  if (leaving) return;
  leaving = 'party';
  schedule();
  hall.classList.add('go3d');
  // Sound may not be on yet if the door was reached by keyboard before the switch. Unlock inside the click.
  const engine = party.engine ?? party.unlock();
  void loadClub();
  if (mode === 'three' && world?.entrance) {
    // The club loads from the flip; on a slow line it may still be coming.
    const slow = setTimeout(() => {
      hint.textContent = 'Opening the door…';
    }, 300);
    await world.entrance.openClub();
    clearTimeout(slow);
    engine?.drop(0.95, site.sections[startSection]?.mix ?? firstMix);
    // The door opens in the picture and the camera walks through; the party's text comes up as it arrives.
    void world.entrance.walk();
    return;
  }
  engine?.drop(0.95, site.sections[startSection]?.mix ?? firstMix);
  zoomStill(partyDoor);
  setTimeout(() => void showParty(), calm.matches ? 0 : 960);
}

async function showParty() {
  const { mountParty } = await loadClub();
  hall.remove();
  for (const img of document.querySelectorAll('img.still')) img.remove();
  stopped = true;
  if (location.pathname !== '/party') history.pushState(null, '', `/party${location.hash}`);
  const lab = mountParty(party, world && worldCanvas ? { world, canvas: worldCanvas } : undefined);
  if (startSection > 0) lab.jumpTo(startSection);
  const stage = document.getElementById('stage');
  if (stage) {
    stage.tabIndex = -1;
    stage.focus({ preventScroll: true });
  }
}

/** Stills: the picture closes in on a door. */
function zoomStill(door: HTMLElement) {
  if (calm.matches) return;
  // Stacked doors: the chosen door comes forward, the other steps back.
  if (mode === 'stack') {
    door.classList.add('zoom');
    return;
  }
  const r = door.getBoundingClientRect();
  for (const img of [stillDark, stillLit]) {
    if (!img) continue;
    img.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height * 0.5}px`;
    img.classList.add('zoom');
  }
}

// ---- the simple door: its light fills the screen and becomes /clean ----
const fill = Object.assign(document.createElement('div'), { id: 'fill' });
fill.setAttribute('aria-hidden', 'true');
let filling = false;

function enterSimple() {
  if (leaving) return;
  leaving = 'simple';
  schedule();
  hall.classList.add('go3d');
  const dark = cleanIsDark();
  // The new page's background, exactly: /clean's --bg in its theme.
  fill.style.background = dark ? '#0e0d0a' : '#f1eee6';
  document.body.append(fill);
  // /clean fades in over this page's last frame, which is that background (both pages opt in;
  // other ways onto /clean do not).
  transition = document.createElement('style');
  transition.textContent = '@view-transition { navigation: auto; }';
  document.head.append(transition);
  party.engine?.hush(calm.matches ? 0.4 : 1.3);
  if (calm.matches) {
    // Reduced motion: a short fade, no camera move.
    startFill(0.3);
    setTimeout(leaveForClean, 320);
    return;
  }
  if (mode === 'three' && world?.entrance) {
    void world.entrance.leave(dark).then(leaveForClean);
    return;
  }
  zoomStill(simpleDoor);
  setTimeout(() => startFill(0.45), 500);
  setTimeout(leaveForClean, 980);
}

/** /clean's theme, chosen as its own first script chooses it: the saved choice, else the system's. */
function cleanIsDark(): boolean {
  let saved: string | null = null;
  try { saved = localStorage.getItem('alex_theme'); } catch { /* storage blocked: follow the system */ }
  if (saved === 'dark' || saved === 'light') return saved === 'dark';
  return !matchMedia('(prefers-color-scheme: light)').matches;
}

function startFill(seconds: number) {
  if (filling) return;
  filling = true;
  fill.style.transitionDuration = `${seconds}s`;
  // Next frame, so the transition starts from 0.
  requestAnimationFrame(() => requestAnimationFrame(() => fill.classList.add('on')));
}

function leaveForClean() {
  // Wait for the fill to settle if it is still going.
  const go = () => location.assign(`/clean${location.hash}`);
  if (fill.classList.contains('on')) setTimeout(go, 60);
  else {
    startFill(0.2);
    setTimeout(go, 260);
  }
}

// Back from /clean: the browser may restore this page as it was left, full of light. Start over.
addEventListener('pageshow', (e) => {
  // Back from /clean restores this page mid-exit: drop the fade opt-in, then start the hallway over.
  if (e.persisted && leaving) {
    transition?.remove();
    location.reload();
  }
});

document.addEventListener('visibilitychange', () => {
  if (!stopped) party.onVisibility(!document.hidden);
});

// ---- per frame ----
// Frame budget (battery). Before the switch the hallway is still: drawn at 30 a second while it
// fades up, then only when something changes (resize). The flip plays at 60. After it, 60 while
// the flashlight moves and 30 when it is still (dust, the porthole and the sign keep the beat).
// The walk through a door runs at 60. Never more than 60, 30 when the window loses focus, and
// nothing while the tab is hidden. Time is real time between drawn frames.
let stopped = false;
let lastDrawn = 0;
/** The next frame follows a rest: its gap was not drawing time. */
let resumed = true;
let shown = false;
let scheduled = false;
/** Draw at least until then (ms): the fade-in, a resize, a flip. */
let drawUntil = 0;
/** 60 a second until then (ms): the flashlight moving, the flip. */
let fastUntil = 0;
let focused = document.hasFocus();
/** The 3D hallway's fade-in: the canvas's opacity transition. */
const FADE_MS = 1500;

function schedule() {
  if (scheduled || stopped || document.hidden) return;
  scheduled = true;
  requestAnimationFrame(frame);
}
/** Draw for `ms` more; `fast` at 60 a second. */
function wakeHall(ms: number, fast = false) {
  const now = performance.now();
  drawUntil = Math.max(drawUntil, now + ms);
  if (fast) fastUntil = Math.max(fastUntil, now + ms);
  schedule();
}

function frame(now: number) {
  scheduled = false;
  if (stopped || document.hidden) return;
  // Stills and stacked doors draw nothing per frame.
  if (!world) {
    resumed = true;
    return;
  }
  // Lit (dust and the beat move), walking out, or flipping: keep drawing. Before the switch: only when asked.
  const live = lit || flipping || leaving !== null;
  const fast = leaving !== null || (flipping && !lit) || now < fastUntil;
  const fps = fast && focused ? 60 : 30;
  if (!live && now >= drawUntil) {
    resumed = true;
    return;
  }
  if (lastDrawn && now - lastDrawn < 1000 / fps - 2) {
    schedule();
    return;
  }
  // Real time since the last drawn frame (a slow device must see its slow frames, and the walk-in must
  // finish on time); one frame's worth only for the first frame after a rest, whose gap was not drawing.
  const dt = resumed || !lastDrawn ? 1 / fps : Math.min(1, (now - lastDrawn) / 1000);
  resumed = false;
  lastDrawn = now;
  party.driver.frozenBeat = calm.matches ? 17.4 : null;
  party.driver.update(pulse, now / 1000);
  // Before the switch there is no sound: the light under the party door holds still instead of keeping a beat no one hears.
  if (!lit && !flipping && !leaving) pulse.kick = 0.5;
  if (world) {
    world.setFrameBudget?.(fps);
    world.render(pulse, dt);
    if (mode === 'three' && !leaving) placeAll();
    const progress = world.entrance?.progress() ?? 0;
    // Most of the way in: hand over to the party page; the world keeps running.
    if (leaving === 'party' && !shown && progress >= 0.7) {
      shown = true;
      void showParty();
    }
    // Most of the way through the simple door: the light becomes the page's background.
    if (leaving === 'simple' && progress >= 0.7) startFill(0.42);
  }
  schedule();
}

addEventListener('focus', () => {
  focused = true;
  wakeHall(100);
});
addEventListener('blur', () => {
  focused = false;
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    resumed = true;
    wakeHall(300);
  }
});

// Back from /party to /: the hallway again, from the start.
addEventListener('popstate', () => {
  if (stopped) location.reload();
});

addEventListener('resize', () => {
  world?.resize(innerWidth, innerHeight);
  placeAll();
  wakeHall(300);
});

// ---- start: the words are on screen already; the hallway loads now ----
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
if (stacked) useStack();
else if (saveData || params.has('nowebgl') || isSlowDevice() || typeof WebGLRenderingContext === 'undefined') useStills();
else requestAnimationFrame(() => setTimeout(() => void start3d(), 0));

