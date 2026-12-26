import './party.css';
import { site } from '../content/site';
import { createBandNormalizer, createPulse, type Pulse, type PulseDriver } from '../pulse/pulse';
import { FakeClock } from '../pulse/fakeClock';
import { createClubWorld } from '../world/clubWorld';
import { createLedWorld } from '../world/ledFallback';
import { isSlowDevice, markSlowDevice } from '../world/slow';
import type { World, WorldFactory } from '../world/types';
import { ScrollMotion } from './motion';
import { buildLayout, handoff, roadToScroll, scrollToRoad, sectionView, type RoadLayout } from './road';
import { renderSections } from './sections';
import { loadParams, type LabParams } from './tuning';

// The party page: the club behind the text, scroll moving the camera between
// six stops. Mounted into the current page so the hallway can hand over to it
// without a page load.

const TEMPLATE = `
  <canvas id="world" aria-hidden="true"></canvas>
  <div id="wash" aria-hidden="true"></div>
  <div id="scrim" aria-hidden="true"></div>
  <main id="stage"></main>
  <div id="spacer" aria-hidden="true"></div>
  <div id="probe-svh" class="probe" aria-hidden="true"></div>
  <div id="probe-lvh" class="probe" aria-hidden="true"></div>`;

export interface MountOptions {
  /** Writes the shared beat state each frame. Defaults to a fake 118 BPM clock. */
  driver?: PulseDriver & { frozenBeat?: number | null };
  /** Extra per-frame work, such as tying the sound to the road. */
  onFrame?: (state: { road: number; reduced: boolean; params: LabParams; dt: number }) => void;
  /** The world was replaced (the 2D wall took over from a 3D room too slow for this device). */
  onWorld?: (world: World) => void;
  /** The 3D world to show. Defaults to the club. */
  world?: WorldFactory;
  /** Called when the tab hides or shows, after rendering stops or starts. */
  onVisibility?: (visible: boolean) => void;
  /** The player at the bottom: told the current stop, measured for layout. Text and scene stay above it. */
  bar: { element: HTMLElement; setStop(stop: number): void };
  /** The beat state to write each frame, when something else (the stereo bar) reads it too. */
  pulse?: Pulse;
  /** Jog wheel offset in beats, read every frame: nudges every beat-driven visual. */
  scratch?: () => number;
  /** True while something outside the scene still needs frames (the page keeps drawing). */
  busy?: () => boolean;
  /** A world already running on its own canvas (the hallway's walk in): mounted as is. */
  existing?: { world: World; canvas: HTMLCanvasElement };
}

export function mountClub(options: MountOptions) {
  document.body.insertAdjacentHTML('beforeend', TEMPLATE);
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  let canvas = $<HTMLCanvasElement>('world');
  // The solid wash is only for the 2D fallback. In the club, text sits over a dark part of the
  // room each camera is aimed at, with a soft dark shade (the scrim) behind it.
  const wash = $<HTMLElement>('wash');
  const scrim = $<HTMLElement>('scrim');
  const stage = $<HTMLElement>('stage');
  const spacer = $<HTMLElement>('spacer');
  const probeSmall = $<HTMLElement>('probe-svh');
  const probeLarge = $<HTMLElement>('probe-lvh');

  const sections = renderSections(stage, site);
  const ids = site.sections.map((section) => section.id);
  const labels = site.sections.map((section) => section.track);
  const params = loadParams();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 899px)');
  const coarse = matchMedia('(pointer: coarse)');

  const pulse = options.pulse ?? createPulse(118);
  const fake = new FakeClock();
  const driver = options.driver ?? fake;
  const normalizeBands = createBandNormalizer();
  // A still frame for reduced motion: the same beat the prototype freezes on.
  const STILL_BEAT = 17.4;
  /** How far text drifts while it fades, px. None with reduced motion. */
  const DRIFT_PX = 36;

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  let drive: World | null = null;
  // ?nowebgl tries the fallback on a machine that has WebGL.
  // A device already found too slow for the 3D this visit starts on the flat wall.
  const forceFlat = new URLSearchParams(location.search).has('nowebgl') || (isSlowDevice() && !options.existing);
  if (options.existing) {
    canvas.replaceWith(options.existing.canvas);
    canvas = options.existing.canvas;
    canvas.id = 'world';
    canvas.className = '';
  }
  try {
    if (forceFlat) throw new Error('WebGL skipped (?nowebgl)');
    drive = options.existing?.world ?? (options.world ?? createClubWorld)(canvas, labels, params);
  } catch (error) {
    console.warn(error);
    document.documentElement.classList.add('no-webgl');
    // No WebGL: the LED wall's dot-matrix scenes on a 2D canvas. A fresh
    // canvas, since a failed WebGL attempt can leave the old one unusable.
    const flat = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(flat);
    canvas = flat;
    try {
      drive = createLedWorld(canvas, labels, params);
    } catch (fallbackError) {
      console.error(fallbackError);
      document.documentElement.classList.add('no-canvas');
    }
  }
  drive?.setTooSlow?.(() => fallBackToFlat());

  /**
   * The 3D room runs under 15 frames a second even at its lowest quality: the LED wall's 2D
   * scenes take over in place. The section, the scroll and the music carry on as they were.
   */
  function fallBackToFlat() {
    if (!drive || document.documentElement.classList.contains('no-webgl')) return;
    markSlowDevice();
    console.warn('The 3D room is too slow on this device: switching to the 2D wall.');
    const old = drive;
    const flat = document.createElement('canvas');
    flat.id = 'world';
    flat.setAttribute('aria-hidden', 'true');
    canvas.replaceWith(flat);
    canvas = flat;
    old.dispose();
    document.documentElement.classList.add('no-webgl');
    try {
      drive = createLedWorld(canvas, labels, params);
    } catch (error) {
      console.error(error);
      drive = null;
      document.documentElement.classList.add('no-canvas');
    }
    canvasW = 0;
    canvasH = 0;
    syncCanvas();
    applyParams();
    applyMotion();
    drive?.setTarget(reduced.matches ? Math.round(road) : road, true);
    if (drive) options.onWorld?.(drive);
    resumed = true;
    wake();
  }

  document.documentElement.classList.add('has-bar');
  /** What the text and the scene must stay above: the player. */
  const bottomControls = () => options.bar.element;
  stage.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-to]');
    if (button) motion.goTo(ids.indexOf(button.dataset.to as (typeof ids)[number]));
  });

  // ---- layout: text stage, scroll length, car position on screen ----
  let layout: RoadLayout = buildLayout(sections.map(() => 0), 1);
  let measured = false;
  let padTop = 0;
  let padBottom = 0;
  let available = 1;
  let heights: number[] = sections.map(() => 0);

  function measure() {
    const road = measured ? scrollToRoad(layout, scrollY) : 0;
    const small = probeSmall.getBoundingClientRect().height;
    const large = probeLarge.getBoundingClientRect().height;
    // Phone: a world can keep the text to a band at the top of the screen.
    const band = narrow.matches ? (drive?.phoneTextBand ?? 1) : 1;
    stage.style.bottom = band < 1 ? 'auto' : '';
    // The band never reaches under the player (it grows while the Deck is open on phones).
    const room = bottomControls().getBoundingClientRect().top - 12;
    stage.style.height = band < 1 ? `${Math.round(Math.min(band * small, room))}px` : '';
    const style = getComputedStyle(stage);
    padTop = parseFloat(style.paddingTop);
    padBottom = parseFloat(style.paddingBottom);
    available = Math.max(1, stage.clientHeight - padTop - parseFloat(style.paddingBottom));
    heights = sections.map((section) => section.offsetHeight);
    layout = buildLayout(heights.map((h) => Math.max(0, Math.ceil(h - available))), (params.roadLength / 100) * small);
    // Enough page to reach the last stop whether or not the address bar is showing.
    spacer.style.height = `${Math.ceil(layout.ends[layout.ends.length - 1] + large + 1)}px`;

    // Phone: the car shows only between stops, when the text has cleared, so
    // it can sit in the middle of the screen above the stop control.
    drive?.setCompact(narrow.matches);
    if (narrow.matches) {
      const bottom = bottomControls().getBoundingClientRect().top;
      const y = band < 1 ? (stage.getBoundingClientRect().bottom + bottom) / 2 : bottom * 0.62;
      drive?.setCarScreen(0.5, y / Math.max(1, canvas.clientHeight));
    } else {
      drive?.setCarScreen(0.7, 0.64);
    }
    // The 2D fallback fills what the text, its wash and the bar leave free:
    // right of the desktop wash, or below the phone text band and its soft edge.
    if (drive?.setFreeArea) {
      const barTop = bottomControls().getBoundingClientRect().top;
      const w = canvas.clientWidth;
      // The club keeps its LED wall right of the text column; the flat picture starts past the wash.
      const flat = document.documentElement.classList.contains('no-webgl');
      if (!narrow.matches) drive.setFreeArea(flat ? w * 0.62 : stage.getBoundingClientRect().right, 0, w, barTop);
      else drive.setFreeArea(0, band < 1 ? stage.getBoundingClientRect().bottom + 56 : barTop * 0.5, w, barTop);
    }

    if (measured) window.scrollTo(0, roadToScroll(layout, road));
    measured = true;
  }

  let canvasW = 0;
  let canvasH = 0;
  function syncCanvas() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === canvasW && h === canvasH) return;
    canvasW = w;
    canvasH = h;
    drive?.resize(w, h);
  }

  // On touch devices a height-only resize is the address bar showing or hiding.
  // The canvas is 100lvh and the layout uses svh, so neither needs to change:
  // ignoring it keeps the scene from jumping.
  let lastW = innerWidth;
  let lastH = innerHeight;
  addEventListener('resize', () => {
    const addressBar = coarse.matches && innerWidth === lastW && Math.abs(innerHeight - lastH) < lastH * 0.3;
    syncCanvas();
    if (addressBar) return;
    lastW = innerWidth;
    lastH = innerHeight;
    measure();
  });
  new ResizeObserver(() => measure()).observe(stage);
  new ResizeObserver(() => measure()).observe(options.bar.element);
  sections.forEach((section) => new ResizeObserver(() => measure()).observe(section));
  document.fonts?.ready.then(() => measure());

  const motion = new ScrollMotion({
    layout: () => layout,
    settleDistancePx: () => (params.settleDistance / 100) * probeSmall.getBoundingClientRect().height,
    settleTime: () => params.settleTime,
    reduced: () => reduced.matches,
  });

  // ---- settings ----
  function applyParams() {
    drive?.setParams(params);
    measure();
  }

  function applyMotion() {
    fake.frozenBeat = reduced.matches ? STILL_BEAT : null;
    if ('frozenBeat' in driver) driver.frozenBeat = reduced.matches ? STILL_BEAT : null;
    drive?.setReducedMotion(reduced.matches);
  }

  reduced.addEventListener('change', applyMotion);
  narrow.addEventListener('change', () => measure());

  syncCanvas();
  applyParams();
  applyMotion();
  window.scrollTo(0, 0);

  // ---- text: one section shows at a time; the rest are hidden and inert ----
  // The road decides whose text it is: the stop left behind until halfway, then the one ahead.
  // The swap itself is a short fade in time, so text is on screen everywhere on the road, and
  // wherever the page comes to rest, one section is fully shown and usable.
  let shownStop = -1;
  let owner = 0;
  const levels: number[] = sections.map((_, i) => (i === 0 ? 1 : 0));
  /** Seconds for the outgoing text to clear, and for the incoming one to arrive. */
  const SWAP_OUT = 0.14;
  const SWAP_IN = 0.2;
  /** The incoming text waits until the outgoing one is at most this visible: never two readable at once. */
  const OVERLAP = 0.3;
  let washHeight = 0;
  /** Soft bottom edge of the phone wash, px. */
  const WASH_EDGE = 56;
  function applyStage(y: number, road: number, dt: number) {
    const phone = narrow.matches;
    // On a stop jump, the stops passed on the way never take the text: it goes from the stop
    // left to the stop chosen, at the jump's halfway point.
    const next = motion.jumpTarget !== null && motion.jumpFrom !== null
      ? (Math.abs(road - motion.jumpFrom) <= Math.abs(road - motion.jumpTarget) ? motion.jumpFrom : motion.jumpTarget)
      : handoff(road, owner);
    owner = next;
    const instant = reduced.matches;
    const othersClear = levels.every((level, i) => i === owner || level <= OVERLAP);
    levels.forEach((level, i) => {
      if (i === owner) levels[i] = instant ? 1 : othersClear ? Math.min(1, level + dt / SWAP_IN) : level;
      else levels[i] = instant ? 0 : Math.max(0, level - dt / SWAP_OUT);
    });
    let shown = 0;
    let intro = 0;
    let textBottom = 0;
    sections.forEach((section, i) => {
      const view = sectionView(layout, i, y);
      const level = levels[i];
      shown = Math.max(shown, level);
      if (i === 0) intro = level;
      const opacity = level;
      const centre = !phone && heights[i] < available ? (available - heights[i]) / 2 : 0;
      const drift = reduced.matches ? 0 : view.drift * DRIFT_PX;
      const top = padTop + centre - view.inner + drift;
      if (level > 0) textBottom = Math.max(textBottom, top + heights[i] + padBottom);
      section.style.transform = `translate3d(0, ${top}px, 0)`;
      section.style.opacity = String(opacity);
      section.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      // Usable only while it is the road's text and fully in.
      const usable = i === owner && level >= 1;
      if (section.inert === usable) section.inert = !usable;
    });
    const washLevel = phone ? Math.min(1, shown * 2) : 1;
    const flat = document.documentElement.classList.contains('no-webgl');
    wash.style.opacity = String(flat ? washLevel * (1 - intro) : 0);
    scrim.style.opacity = String(flat ? Math.min(1, intro * (phone ? 2 : 1)) : washLevel);
    // Phone: the wash is only as tall as the text plus a soft edge, so short
    // sections still show the scene below them. Text that reaches the bottom of
    // the stage gets the whole screen.
    if (phone) {
      // A banded stage never takes the whole screen: the wash stops at its edge.
      const banded = stage.style.height !== '';
      const full = textBottom >= stage.clientHeight - 1;
      const h = Math.ceil((full ? (banded ? stage.clientHeight : canvasH) : textBottom) + WASH_EDGE);
      if (h !== washHeight) {
        washHeight = h;
        wash.style.height = `${h}px`;
        scrim.style.height = `${h}px`;
      }
    } else if (washHeight !== 0) {
      washHeight = 0;
      wash.style.height = '';
    }
    const stop = Math.round(road);
    if (stop !== shownStop) {
      shownStop = stop;
      options.bar.setStop(stop);
    }
  }

  // ---- one loop: motion, clock, world, text, HUD ----
  // Frame budget (battery): at most 60 frames a second, 30 once the window loses focus or after
  // IDLE_SLOW without input. Nothing is drawn once the room is still: paused, reduced motion, or
  // (music on) visuals rested after IDLE_REST without input. Scroll, pointer, keys, resize and
  // the page's own controls wake it. Time is real time between drawn frames, so speeds and the
  // beat do not change with the rate.
  const IDLE_SLOW = 20_000;
  const IDLE_REST = 180_000;
  /** After an input, keep drawing this long for things that ease on their own (text, glow, camera). */
  const AWAKE_MS = 3000;
  /** After the room has come to rest, a few more frames for the LED wall's held picture. */
  const REST_TAIL_MS = 600;
  let lastDrawn = 0;
  /** The next frame follows a rest: its gap was not drawing time. */
  let resumed = true;
  /** Longest step one frame may take, s: only a debugger stop or a frozen tab comes near it. */
  const MAX_STEP = 1;
  let running = !document.hidden;
  let road = 0;
  let scheduled = false;
  let lastInput = performance.now();
  let awakeUntil = performance.now() + AWAKE_MS;
  let stillSince = -1;
  let focused = document.hasFocus();
  const restDriver = driver as PulseDriver & { sleep?: boolean };

  function schedule() {
    if (scheduled || !running) return;
    scheduled = true;
    requestAnimationFrame(frame);
  }
  /** Any input or control change: draw again now, for at least AWAKE_MS. */
  function wake() {
    const now = performance.now();
    lastInput = now;
    awakeUntil = Math.max(awakeUntil, now + AWAKE_MS);
    if (restDriver.sleep) restDriver.sleep = false;
    stillSince = -1;
    schedule();
  }
  for (const type of ['scroll', 'wheel', 'pointerdown', 'pointermove', 'keydown', 'touchstart', 'input', 'resize'] as const) {
    addEventListener(type, wake, { passive: true, capture: true });
  }
  addEventListener('focus', () => {
    focused = true;
    wake();
  });
  addEventListener('blur', () => {
    focused = false;
  });
  reduced.addEventListener('change', wake);

  function tick(now: number, dt: number) {
    motion.update(now);
    const y = scrollY;
    road = scrollToRoad(layout, y);
    pulse.scratch = options.scratch?.() ?? 0;
    driver.update(pulse, now / 1000);
    normalizeBands(pulse, reduced.matches ? 0 : dt);
    if (drive) {
      // Reduced motion: no travel, the car jumps to whichever stop is nearer.
      drive.setTarget(reduced.matches ? Math.round(road) : road);
      drive.render(pulse, dt);
    }
    applyStage(y, road, dt);
    options.onFrame?.({ road, reduced: reduced.matches, params, dt });
  }

  /** Something still moving on its own: the camera, a text swap, a scroll settling, the room easing to rest. */
  function busy(now: number) {
    if (now < awakeUntil || motion.mode !== 'idle') return true;
    if (levels.some((level) => level > 0 && level < 1)) return true;
    const s = drive?.stats();
    if (s && (s.speed > 1e-3 || Math.abs(s.position - (reduced.matches ? Math.round(road) : road)) > 1e-3)) return true;
    // Music (or the fake clock) moving the room: draw. At rest (paused, rested or reduced motion): a short tail, then stop.
    const moving = !reduced.matches && pulse.rest < 0.999;
    if (moving || options.busy?.()) {
      stillSince = -1;
      return true;
    }
    if (stillSince < 0) stillSince = now;
    return now - stillSince < REST_TAIL_MS;
  }

  function frame(now: number) {
    scheduled = false;
    if (!running) return;
    const idle = now - lastInput;
    // Long idle with the music on: the visuals come to rest; the music carries on.
    if (idle > IDLE_REST && !restDriver.sleep) restDriver.sleep = true;
    const fps = !focused || idle > IDLE_SLOW ? 30 : 60;
    // A frame early by less than 2 ms counts (refresh timing jitters).
    if (lastDrawn && now - lastDrawn < 1000 / fps - 2) {
      schedule();
      return;
    }
    // Real time since the last drawn frame, however long (slow devices must see their slow frames, and
    // the walk-in must finish on time). Only the first frame after a rest (or a hidden tab, or the start)
    // steps one frame's worth, since the gap there was not drawing time. MAX_STEP only guards a debugger stop.
    const dt = resumed || !lastDrawn ? 1 / fps : Math.min(MAX_STEP, (now - lastDrawn) / 1000);
    resumed = false;
    lastDrawn = now;
    drive?.setFrameBudget?.(fps);
    tick(now, dt);

    if (busy(now)) schedule();
    else resumed = true;
  }

  // Nothing is drawn while the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    options.onVisibility?.(running);
    if (running) {
      resumed = true;
      wake();
    }
  });

  schedule();

  // ---- the page's handle on the club ----
  const lab = {
    goTo: (stop: number) => {
      motion.goTo(stop);
      wake();
    },
    /** Draw again: for the page's own controls (sound, faders, discs, skins). */
    wake,
    /** Open on a stop without travel, as a deep link does. */
    jumpTo: (stop: number) => {
      wake();
      window.scrollTo(0, roadToScroll(layout, stop));
      drive?.setTarget(stop, true);
    },
    get world() {
      return drive;
    },
  };
  return lab;
}
