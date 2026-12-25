import type { ClubProject } from './data';
import './screen.css';

// The Projects scene's LED wall: the real site, desktop and phone side by side,
// laid over the wall in the page itself so it stays sharp, true to color and clear
// of the room's beams, haze and bloom. A perspective transform pins it to the
// wall's four corners each frame. Before a record is picked it turns through all
// four sites, so the wall is never empty. A small canvas copy of it goes to the
// 3D wall, which lights the room in the site's colors and shows it while the
// sharp layer fades in and out with the section.
// Images load when they are about to show, not before.

/** The wall's shape (src/world/club/led.ts LED_ASPECT). */
const ASPECT = 96 / 34;
const BASE_W = 1000;
const BASE_H = BASE_W / ASPECT;
/** Seconds each site stays on the wall before the next, and the crossfade between them. */
const HOLD = 9;
const FADE = 1.2;
/** Scroll speed through a site, base px a second (a slow read, never a flick). */
const SCROLL = 16;
/** Where the desktop and phone views sit on the wall, base px. Desktop at 16:10, phone at 390:844. */
const DESK = { x: 160, y: 22, w: 496, h: 310 };
const PHONE = { x: 696, y: 22, w: 143, h: 310 };
const CONTENT_W = PHONE.x + PHONE.w - DESK.x;
/** Space kept between the views and the visible edge of the wall, base px. */
const EDGE = 28;

interface Shot {
  root: HTMLElement;
  desk: HTMLImageElement;
  phone: HTMLImageElement;
  /** Seconds into its scroll. */
  time: number;
  project: number;
}

export interface WallScreen {
  readonly element: HTMLElement;
  /** The small copy for the 3D wall. */
  readonly canvas: HTMLCanvasElement;
  /** The loaded record, or null to turn through all of them. */
  setLoaded(index: number | null): void;
  /** Paused: the sites stop turning and scrolling until a record is loaded or play is pressed. */
  setPaused(paused: boolean): void;
  /**
   * Once a frame. `quad`: the wall's corners on screen, or null. `level`: how much of the
   * Projects section is showing, 0 to 1. `still`: reduced motion (no scroll, no turning).
   */
  frame(quad: number[] | null, level: number, dt: number, still: boolean): void;
  destroy(): void;
}

export function mountWallScreen(after: Element, projects: readonly ClubProject[]): WallScreen {
  const element = document.createElement('div');
  element.id = 'screen';
  element.setAttribute('aria-hidden', 'true');
  element.style.width = `${BASE_W}px`;
  element.style.height = `${BASE_H}px`;
  after.after(element);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = Math.round(256 / ASPECT);
  const g = canvas.getContext('2d')!;

  function makeShot(): Shot {
    const root = document.createElement('div');
    root.className = 'screen-shot';
    const content = document.createElement('div');
    content.className = 'screen-content';
    Object.assign(content.style, { left: `${DESK.x}px`, width: `${CONTENT_W}px`, height: `${BASE_H}px` });
    const deskFrame = document.createElement('div');
    deskFrame.className = 'screen-desk';
    const phoneFrame = document.createElement('div');
    phoneFrame.className = 'screen-phone';
    for (const [frame, at] of [[deskFrame, DESK], [phoneFrame, PHONE]] as const)
      Object.assign(frame.style, { left: `${at.x - DESK.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
    const desk = new Image();
    const phone = new Image();
    for (const img of [desk, phone]) {
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
    }
    deskFrame.append(desk);
    phoneFrame.append(phone);
    content.append(deskFrame, phoneFrame);
    root.append(content);
    element.append(root);
    return { root, desk, phone, time: 0, project: -1 };
  }
  // Two layers: the one showing and the one fading in over it.
  const shots = [makeShot(), makeShot()];
  let front = 0;
  let fade = 1;
  let held = 0;
  let loaded: number | null = null;
  let rotation = 0;
  let paused = false;
  let wasStill: boolean | null = null;
  let preloaded = -1;
  /** The views' placement inside the part of the wall that is on screen, eased. */
  const fit = { shift: 0, scale: 1, ready: false };

  function show(shot: Shot, index: number) {
    if (shot.project === index) return;
    const p = projects[index];
    shot.project = index;
    shot.time = 0;
    shot.root.style.setProperty('--stage', p.brand.stage);
    shot.root.style.setProperty('--sleeve', p.brand.sleeve);
    shot.desk.src = p.shots.desk;
    shot.phone.src = p.shots.phone;
  }
  /** Starts the crossfade to another site. */
  function go(index: number, instant: boolean) {
    if (shots[front].project === index && fade >= 1) return;
    const back = shots[1 - front];
    show(back, index);
    front = 1 - front;
    fade = instant ? 1 : 0;
    held = 0;
  }
  show(shots[0], 0);

  /** How far down the site has scrolled, as a share of the part below the first screen. */
  function scroll(shot: Shot, still: boolean) {
    const room = (img: HTMLImageElement, box: typeof DESK) =>
      img.naturalWidth ? Math.max(0, (img.naturalHeight / img.naturalWidth) * box.w - box.h) : 0;
    const deskRoom = room(shot.desk, DESK);
    const phoneRoom = room(shot.phone, PHONE);
    // Down slowly, a pause at the bottom, then a fade back to the top (in the next turn).
    const along = still ? 0 : Math.min(1, (shot.time * SCROLL) / Math.max(1, deskRoom));
    const eased = along * along * (3 - 2 * along);
    shot.desk.style.transform = `translateY(${-eased * deskRoom}px)`;
    shot.phone.style.transform = `translateY(${-eased * phoneRoom}px)`;
    return eased;
  }

  /** The small copy: the stage color, the site's top, its phone view beside it. */
  function paint(still: boolean) {
    const shot = shots[front];
    const p = projects[Math.max(0, shot.project)];
    g.globalAlpha = 1;
    g.fillStyle = p.brand.stage;
    g.fillRect(0, 0, canvas.width, canvas.height);
    const draw = (s: Shot, alpha: number) => {
      g.globalAlpha = alpha;
      const along = still ? 0 : Math.min(1, (s.time * SCROLL) / 2000);
      for (const [img, x, w] of [[s.desk, 0.07, 0.58], [s.phone, 0.73, 0.2]] as const) {
        if (!img.complete || !img.naturalWidth) continue;
        const dw = canvas.width * w;
        const dh = canvas.height * 0.84;
        const sh = (dh / dw) * img.naturalWidth;
        const sy = Math.max(0, (img.naturalHeight - sh) * along * 0.4);
        g.drawImage(img, 0, sy, img.naturalWidth, Math.min(sh, img.naturalHeight - sy), canvas.width * x, canvas.height * 0.08, dw, dh);
      }
    };
    if (fade < 1 && shots[1 - front].project >= 0) draw(shots[1 - front], 1);
    draw(shot, fade);
    // Most sites are white: at full strength the 3D wall would bloom over the room. The sharp
    // layer covers it at Projects; this copy only lights the room and stands in while it fades.
    g.globalAlpha = 0.6;
    g.fillStyle = '#000';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalAlpha = 1;
  }

  return {
    element,
    canvas,
    setLoaded(index) {
      loaded = index;
      if (index !== null) go(index, wasStill === true);
      else rotation = Math.max(0, shots[front].project);
    },
    setPaused(value) {
      paused = value;
    },
    frame(quad, level, dt, still) {
      if (wasStill !== still) {
        wasStill = still;
        // Reduced motion: a still site, no turning. The loaded one, or the first.
        if (still) go(loaded ?? 0, true);
      }
      const step = Math.max(0, dt);
      // The pause button holds the turning wall; a loaded record always plays.
      const halt = still || (paused && loaded === null);
      // Turn through the sites while nothing is loaded and the section shows.
      if (loaded === null && !halt && level > 0.5) {
        held += step;
        if (held > HOLD && fade >= 1) {
          rotation = (rotation + 1) % projects.length;
          go(rotation, false);
        }
      }
      // Load the next site's pictures a few seconds before it is due.
      const upcoming = (rotation + 1) % projects.length;
      if (loaded === null && !halt && held > HOLD - 3 && preloaded !== upcoming) {
        preloaded = upcoming;
        for (const src of [projects[upcoming].shots.desk, projects[upcoming].shots.phone]) new Image().src = src;
      }
      fade = still ? 1 : Math.min(1, fade + step / FADE);
      // Away from Projects the screen is hidden: nothing to scroll or paint.
      if (!quad || level <= 0.001) {
        if (element.style.visibility !== 'hidden') element.style.visibility = 'hidden';
        return;
      }
      for (const shot of shots) if (level > 0) shot.time += halt ? 0 : step;
      shots[front].root.style.zIndex = '2';
      shots[1 - front].root.style.zIndex = '1';
      shots[front].root.style.opacity = String(fade);
      shots[1 - front].root.style.opacity = fade < 1 ? '1' : '0';
      const end = scroll(shots[front], still);
      if (fade < 1) scroll(shots[1 - front], still);
      // At the bottom of a loaded site: hold, then fade back to its top.
      if (loaded !== null && !still && end >= 1 && fade >= 1) {
        held += step;
        if (held > 3) {
          const shot = shots[front];
          const other = shots[1 - front];
          show(other, loaded);
          other.time = 0;
          front = 1 - front;
          fade = 0;
          held = 0;
          shot.time = 0;
        }
      }
      paint(still);

      if (!quad || level <= 0.001) {
        element.style.visibility = 'hidden';
        return;
      }
      element.style.visibility = 'visible';
      element.style.opacity = String(Math.min(1, level));
      const t = projective(quad);
      element.style.transform = css(t);
      // A wide wall seen from the side runs off the screen: keep both views on the part that shows.
      const [from, to] = visibleSpan(t, innerWidth);
      const room = Math.max(1, to - from - EDGE * 2);
      const scale = Math.min(1, room / CONTENT_W);
      const centre = (from + to) / 2;
      const shift = Math.min(BASE_W - EDGE - DESK.x - CONTENT_W * scale, Math.max(EDGE - DESK.x, centre - (CONTENT_W * scale) / 2 - DESK.x));
      const k = !fit.ready || still ? 1 : 1 - Math.exp(-step / 0.3);
      fit.shift += (shift - fit.shift) * k;
      fit.scale += (scale - fit.scale) * k;
      fit.ready = true;
      element.style.setProperty('--fit', `translateX(${fit.shift.toFixed(1)}px) scale(${fit.scale.toFixed(4)})`);
    },
    destroy() {
      element.remove();
    },
  };
}

// ---- the perspective transform that puts a BASE_W × BASE_H box on four points ----

type M3 = number[];
const adj = (m: M3): M3 => [
  m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
  m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
  m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
];
const mul = (a: M3, b: M3): M3 => {
  const c: M3 = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return c;
};
const mulv = (m: M3, v: number[]) => [0, 1, 2].map((i) => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
function basis(p: number[]): M3 {
  const m = [p[0], p[2], p[4], p[1], p[3], p[5], 1, 1, 1];
  const v = mulv(adj(m), [p[6], p[7], 1]);
  return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]);
}

/** The projective map taking the box's corners to the quad's (top left, top right, bottom right, bottom left). */
function projective(quad: number[]): M3 {
  // basis() wants top left, top right, bottom left, bottom right.
  const dst = [quad[0], quad[1], quad[2], quad[3], quad[6], quad[7], quad[4], quad[5]];
  const src = [0, 0, BASE_W, 0, 0, BASE_H, BASE_W, BASE_H];
  const t = mul(basis(dst), adj(basis(src)));
  for (let i = 0; i < 9; i++) t[i] /= t[8];
  return t;
}
const css = (t: M3) => `matrix3d(${t[0]},${t[3]},0,${t[6]},${t[1]},${t[4]},0,${t[7]},0,0,1,0,${t[2]},${t[5]},0,${t[8]})`;

/** Which part of the box's width lands inside the screen's width, base px, along its middle. */
function visibleSpan(t: M3, screenW: number): [number, number] {
  let from = BASE_W;
  let to = 0;
  for (let x = 0; x <= BASE_W; x += 10) {
    const [X, , W] = mulv(t, [x, BASE_H / 2, 1]);
    const sx = X / W;
    if (W > 0 && sx >= 0 && sx <= screenW) {
      from = Math.min(from, x);
      to = Math.max(to, x);
    }
  }
  return to > from ? [from, to] : [0, BASE_W];
}
