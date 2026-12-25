import { BAND_COUNT, type Pulse } from '../../pulse/pulse';
import { ERAS, type EraId } from '../eras';
import { COBALT, type Skin } from '../skin';
import type { ShowState, StackLights } from '../types';

// The LED wall's picture: a trip through equalizer history, one era per
// section (src/world/eras.ts). Each era draws a whole frame on a 2D canvas at
// any size: the club uploads it to the wall, the 2D fallback draws it to fill
// the free part of the page. Detail and smoothness grow era by era; the era
// sets shape, resolution and motion, the skin sets color.
//
// Era changes land on a beat, at most one every ERA_GAP beats, with a short
// mosaic: the old picture breaks into blocks and the new one forms from
// blocks. Every block moves straight from its old average to its new average
// color, so the picture's brightness changes once, smoothly: no flash.
// Flash safety inside the eras: motion that follows the music is smoothed
// (fast rise, slow fall) and nothing large switches on and off.

/** Width over height of the club's LED wall. */
export const LED_ASPECT = 96 / 34;
/** The club wall's canvas size, px. */
export const WALL_WIDTH = 768;
export const WALL_HEIGHT = 272;
/** Fewest beats between two era changes. */
const ERA_GAP = 2;
/** Seconds the mosaic between two eras takes. */
const MORPH = 0.55;

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

interface Paint {
  skin: Skin;
  ink: Rgb;
  deep: Rgb;
  background: Rgb;
  dim: Rgb;
  lit: Rgb;
  peak: Rgb;
  accent: Rgb;
  /** Lit LEDs: the skin's main color halfway to its light color, saturated. Peaks alone go white. */
  glow: Rgb;
}

/** Where a particle left the picture, for the room to carry on. Picture fractions, 0 to 1. */
export interface Exit {
  u: number;
  v: number;
  dx: number;
  dy: number;
}

interface Frame {
  g: Ctx;
  w: number;
  h: number;
  /** Size unit for text and details: the height of a wall-shaped picture, whatever the shape. */
  u: number;
  pulse: Pulse;
  dt: number;
  still: boolean;
  show: ShowState;
  /** The Stack groups' live state, when the page sends it. */
  stack: StackLights | null;
  paint: Paint;
  exits: Exit[];
  /** The part of the wall the camera shows, 0 to 1 across: on a phone the edges are off screen. */
  visible: readonly [number, number];
}

interface EraPainter {
  draw(f: Frame): void;
  resize?(w: number, h: number): void;
}

const hex = (value: string): Rgb => {
  const n = parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (c: Rgb, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function paintOf(skin: Skin): Paint {
  return {
    skin,
    ink: hex(skin.ink),
    deep: hex(skin.deep),
    background: hex(skin.background),
    dim: hex(skin.dim),
    lit: hex(skin.lit),
    peak: hex(skin.peak),
    accent: hex(skin.accent),
    glow: mix(hex(skin.background), hex(skin.lit), 0.45),
  };
}

/** Eases toward a goal: fast up, slow down. A still frame lands at once. */
function follow(current: number, goal: number, dt: number, still: boolean, rise = 0.04, fall = 0.3) {
  if (still) return goal;
  return current + (goal - current) * (1 - Math.exp(-dt / (goal > current ? rise : fall)));
}

/** Average level over a share of the spectrum, 0 to 1. */
function bandLevel(levels: Float32Array, from: number, to: number) {
  const a = Math.floor(from * BAND_COUNT);
  const b = Math.max(a + 1, Math.floor(to * BAND_COUNT));
  let sum = 0;
  for (let i = a; i < b; i++) sum += levels[i];
  return sum / (b - a);
}

/** A typeset label for the later eras. Fonts come from the page (Saira, Michroma). */
function label(g: Ctx, text: string, x: number, y: number, size: number, color: string, weight = 600, family = 'Saira') {
  g.font = `${weight} ${Math.round(size)}px ${family}, system-ui, sans-serif`;
  g.fillStyle = color;
  g.fillText(text, x, y);
}

// ---------------------------------------------------------------------------
// 1. About 2000, car stereo: a very coarse grid of round dots, chunky
// segmented bars, falling peak caps. Everything steps on a 12 Hz tick.

const MATRIX_TICK = 1 / 12;

function matrixEra(): EraPainter {
  let cols = 0;
  let rows = 0;
  let heights: number[] = [];
  let caps: number[] = [];
  let holds: number[] = [];
  let glow = new Float32Array(0);
  let lit = new Uint8Array(0);
  let tick = 0;
  return {
    draw({ g, w, h, pulse, dt, still, paint }) {
      const pitch = Math.max(w, h) / 32;
      const c = Math.max(6, Math.floor(w / pitch));
      const r = Math.max(6, Math.floor(h / pitch));
      if (c !== cols || r !== rows) {
        cols = c;
        rows = r;
        glow = new Float32Array(cols * rows);
        lit = new Uint8Array(cols * rows);
      }
      const bars = Math.max(2, Math.floor((cols + 1) / 3));
      if (heights.length !== bars) {
        heights = new Array(bars).fill(0);
        caps = new Array(bars).fill(0);
        holds = new Array(bars).fill(0);
      }
      // The bars use every row.
      const top = 0;
      const span = rows - top;
      tick += dt;
      if (still || tick >= MATRIX_TICK) {
        tick = still ? 0 : tick % MATRIX_TICK;
        for (let b = 0; b < bars; b++) {
          const level = bandLevel(pulse.levels, (b / bars) * 0.85, ((b + 1) / bars) * 0.85);
          const height = Math.round(clamp01(0.06 + 0.94 * level ** 2.2) * (span - 1));
          heights[b] = height;
          if (still) caps[b] = Math.min(span - 1, height + 1);
          else if (height >= caps[b]) {
            caps[b] = Math.min(span - 1, height + 1);
            holds[b] = 5;
          } else if (holds[b] > 0) holds[b]--;
          else caps[b] = Math.max(height + 1, caps[b] - 1);
        }
        lit.fill(0);
        const width = bars * 3 - 1;
        const x0 = Math.floor((cols - width) / 2);
        for (let b = 0; b < bars; b++) {
          for (let k = 0; k < 2; k++) {
            const x = x0 + b * 3 + k;
            if (x < 0 || x >= cols) continue;
            for (let y = 0; y < heights[b]; y++) lit[(rows - 1 - y) * cols + x] = 1;
            lit[(rows - 1 - caps[b]) * cols + x] = 3;
          }
        }
      }
      // Segments light at once and fade in a fifth of a second, like the real thing.
      const fade = still ? Infinity : 5 * dt;
      g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.35));
      g.fillRect(0, 0, w, h);
      const ox = (w - cols * pitch) / 2;
      const oy = (h - rows * pitch) / 2;
      const off = rgba(paint.dim, 0.32);
      const radius = pitch * 0.36;
      for (let i = 0; i < cols * rows; i++) {
        const on = lit[i];
        glow[i] = on ? 1 : Math.max(0, glow[i] - fade);
        const x = ox + (i % cols + 0.5) * pitch;
        const y = oy + (Math.floor(i / cols) + 0.5) * pitch;
        if (Math.floor(i / cols) < top) continue;
        const v = glow[i];
        // Segments in the skin's color, the top four lighter, like the red end of a meter; caps go white.
        const hot = Math.floor(i / cols) < top + 4;
        g.fillStyle = v <= 0.01 ? off : rgba(mix(paint.dim, on === 3 ? paint.peak : hot ? paint.lit : paint.glow, v));
        g.beginPath();
        g.arc(x, y, radius, 0, Math.PI * 2);
        g.fill();
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 2. About 2002, animated car display: a small square-pixel screen with gaps,
// four shades, playing a looping pixel movie. A tower crane lowers blocks and
// a building rises floor by floor, one block per beat. Frames step four times a beat.

function pixelEra(): EraPainter {
  let cols = 0;
  let rows = 0;
  let px = new Uint8Array(0);
  const set = (x: number, y: number, shade: number) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    const i = y * cols + x;
    if (shade > px[i]) px[i] = shade;
  };
  const rect = (x: number, y: number, w: number, h: number, shade: number) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, shade);
  };
  return {
    draw({ g, w, h, pulse, paint }) {
      const pitch = Math.max(Math.min(h / 30, w / 40), Math.max(w, h) / 120);
      cols = Math.max(24, Math.floor(w / pitch));
      rows = Math.max(20, Math.floor(h / pitch));
      if (px.length !== cols * rows) px = new Uint8Array(cols * rows);
      px.fill(0);
      // The movie's clock: four frames a beat.
      const beat = Math.floor(pulse.beat * 4) / 4;
      const ground = rows - 3;
      rect(0, ground + 1, cols, 1, 2);
      for (let x = (Math.floor(beat / 2) % 4); x < cols; x += 4) set(x, ground + 2, 1);
      // Two clouds drifting a pixel every two beats.
      for (let k = 0; k < 2; k++) {
        const cx = ((Math.floor(beat / 2) + k * 37) % (cols + 12)) - 6;
        const cy = 4 + k * 4;
        rect(cx, cy, 6, 1, 1);
        rect(cx + 1, cy - 1, 3, 1, 1);
      }
      const block = 4;
      const across = 4;
      const floorRows = 3;
      const floors = Math.max(3, Math.min(14, Math.floor((ground - 9) / floorRows)));
      const count = across * floors;
      const bx = Math.round(cols * 0.42 - (across * block) / 2);
      const n = Math.floor(beat) % (count + 6);
      const placed = Math.min(n, count);
      for (let i = 0; i < placed; i++) {
        const x = bx + (i % across) * block;
        const y = ground - floorRows * (1 + Math.floor(i / across)) + 1;
        rect(x, y, block, 1, 2);
        rect(x, y + 1, 1, floorRows - 1, 2);
        // Windows: lit in a fixed pattern, the newest block fully lit.
        const newest = i === placed - 1 && n <= count;
        if (newest) rect(x + 1, y + 1, block - 1, floorRows - 1, 3);
        else if ((i * 5) % 3 !== 0) set(x + 2, y + 1, 3);
      }
      // The crane: a lattice mast, the jib, a counterweight and the cab.
      const top = 3;
      const mast = bx + across * block + 5;
      for (let y = top; y <= ground; y++) {
        set(mast, y, 2);
        set(mast + 2, y, 2);
        if (y % 2) set(mast + 1, y, 1);
      }
      rect(bx - 4, top, mast - bx + 13, 1, 2);
      for (let x = bx - 4; x < mast; x += 2) set(x, top + 1, 1);
      rect(mast + 6, top + 1, 3, 2, 2);
      rect(mast, top - 2, 3, 2, 2);
      set(mast + 1, top - 2, 3);
      if (n < count) {
        const f = (pulse.beat * 4 - Math.floor(pulse.beat) * 4) / 4;
        const step = Math.floor(f * 4) / 4;
        const hx = bx + (n % across) * block + 1;
        const landing = ground - floorRows * (1 + Math.floor(n / across)) + 1;
        const hy = top + 1 + Math.round((landing - top - 2) * Math.min(1, step * 1.34));
        rect(hx - 1, top + 1, 3, 1, 3);
        for (let y = top + 2; y < hy; y++) set(hx + 1, y, 1);
        rect(hx - 1, hy, block, 2, 2);
      }
      // A pixel sun in the free corner, its rays turning a step every beat.
      const sx = Math.max(6, Math.round(cols * 0.1));
      const sy = 7;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) set(sx + i, sy + j, 3);
      const rays = Math.floor(beat) % 2 ? [[0, -4], [0, 4], [-4, 0], [4, 0]] : [[-3, -3], [3, -3], [-3, 3], [3, 3]];
      for (const [dx, dy] of rays) set(sx + dx, sy + dy, 2);

      g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.2));
      g.fillRect(0, 0, w, h);
      const ox = (w - cols * pitch) / 2;
      const oy = (h - rows * pitch) / 2;
      const size = pitch * 0.84;
      const shades = [rgba(paint.dim, 0.32), rgba(mix(paint.dim, paint.glow, 0.55)), rgba(paint.glow), rgba(paint.lit)];
      for (let s = 0; s < 4; s++) {
        g.fillStyle = shades[s];
        for (let i = 0; i < px.length; i++) {
          if (px[i] !== s) continue;
          g.fillRect(ox + (i % cols) * pitch, oy + Math.floor(i / cols) * pitch, size, size);
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 3. About 2004, desktop music player: the loaded CD spins inside a circular
// spectrum, its bars leaving soft trails on a dark gradient.

const RING_BARS = 56;

function playerEra(): EraPainter {
  const trail = document.createElement('canvas');
  const tg = trail.getContext('2d')!;
  const bars = new Float32Array(RING_BARS);
  return {
    resize(w, h) {
      trail.width = w;
      trail.height = h;
    },
    draw({ g, w, h, u, pulse, dt, still, show, paint }) {
      if (show.screen) {
        // Projects: the site the page shows on the wall, at its own shape (the 2D fallback's
        // picture can be taller than the wall), dark around it.
        const src = show.screen as { width: number; height: number };
        const scale = Math.min(w / src.width, h / src.height);
        const dw = src.width * scale;
        const dh = src.height * scale;
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, h);
        g.drawImage(show.screen, (w - dw) / 2, (h - dh) / 2, dw, dh);
        return;
      }
      if (trail.width !== w || trail.height !== h) {
        trail.width = w;
        trail.height = h;
      }
      const wide = w / h > 1.5;
      const cx = wide ? w * 0.36 : w / 2;
      const ring = Math.min(h, w) * (wide ? 0.25 : 0.2);
      const cy = wide ? h / 2 : Math.min(h * 0.42, h - ring * 2.4 - u * 0.25);
      const reach = ring * 0.75;
      for (let i = 0; i < RING_BARS; i++) {
        const half = RING_BARS / 2;
        const band = i < half ? i / half : (RING_BARS - 1 - i) / half;
        bars[i] = follow(bars[i], bandLevel(pulse.levels, band * 0.85, band * 0.85 + 0.04), dt, still, 0.05, 0.25);
      }
      // Trails: the last frames fade out behind the new bars.
      tg.globalCompositeOperation = 'destination-out';
      tg.fillStyle = `rgba(0,0,0,${still ? 1 : 1 - Math.exp(-dt / 0.16)})`;
      tg.fillRect(0, 0, w, h);
      tg.globalCompositeOperation = 'source-over';
      tg.lineCap = 'round';
      tg.lineWidth = ((Math.PI * 2 * ring) / RING_BARS) * 0.5;
      const turn = (pulse.beat / 64) * Math.PI * 2;
      for (let i = 0; i < RING_BARS; i++) {
        const a = (i / RING_BARS) * Math.PI * 2 - Math.PI / 2 + turn;
        const len = ring * 0.08 + bars[i] * reach;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const v = bars[i];
        tg.strokeStyle = rgba(v > 0.8 ? mix(paint.lit, paint.peak, (v - 0.8) / 0.2) : mix(paint.glow, paint.lit, v / 0.8), 0.9);
        tg.beginPath();
        tg.moveTo(cx + cos * ring, cy + sin * ring);
        tg.lineTo(cx + cos * (ring + len), cy + sin * (ring + len));
        tg.stroke();
      }
      const back = g.createRadialGradient(cx, cy, ring * 0.5, cx, cy, Math.max(w, h) * 0.7);
      back.addColorStop(0, rgba(mix(paint.ink, paint.deep, 0.3)));
      back.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.55)));
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      g.drawImage(trail, 0, 0);

      const disc = ring * 0.82;
      const spin = (pulse.beat / 4) * Math.PI * 2;
      if (show.disc) {
        g.save();
        g.translate(cx, cy);
        g.rotate(spin);
        // Rainbow-free shine: the skin's light colors swept around the disc.
        const shine = typeof g.createConicGradient === 'function' ? g.createConicGradient(0, 0, 0) : null;
        const stops: [number, Rgb][] = [[0, paint.dim], [0.12, paint.peak], [0.25, paint.lit], [0.5, paint.dim], [0.62, paint.peak], [0.75, paint.lit], [1, paint.dim]];
        if (shine) stops.forEach(([at, c]) => shine.addColorStop(at, rgba(c)));
        g.fillStyle = shine ?? rgba(paint.lit);
        g.beginPath();
        g.arc(0, 0, disc, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgba(paint.background);
        g.beginPath();
        g.arc(0, 0, disc * 0.4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgba(paint.peak, 0.8);
        g.fillRect(-disc * 0.3, -disc * 0.05, disc * 0.18, disc * 0.1);
        g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.4));
        g.beginPath();
        g.arc(0, 0, disc * 0.1, 0, Math.PI * 2);
        g.fill();
        g.restore();
      } else {
        // An empty tray: a dashed ring turning slowly.
        g.save();
        g.translate(cx, cy);
        g.rotate(spin / 4);
        g.setLineDash([disc * 0.2, disc * 0.12]);
        g.lineWidth = Math.max(1.5, h * 0.008);
        g.strokeStyle = rgba(paint.glow, 0.9);
        g.beginPath();
        g.arc(0, 0, disc, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (!show.disc) return;
      const size = u * 0.075;
      const tx = wide ? cx + ring + reach + w * 0.04 : w * 0.08;
      const ty = wide ? h * 0.46 : cy + ring + reach + size * 2.6;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      label(g, 'Now playing', tx, ty - size * 1.4, size * 0.6, rgba(paint.glow), 400);
      label(g, show.disc.label, tx, ty, size, rgba(paint.lit));
    },
  };
}

// ---------------------------------------------------------------------------
// 4. About 2008, glossy: four rounded glass meter tubes with a shine, a peak
// line and a mirror reflection on a glossy floor. They follow the faders.

/** Which part of the spectrum each stack group's tube listens to. */
const TUBE_BANDS: [number, number][] = [[0, 0.08], [0.45, 0.8], [0.04, 0.18], [0.2, 0.45]];

function glassEra(): EraPainter {
  const meters = new Float32Array(4);
  const caps = new Float32Array(4);
  const panel = (g: Ctx, x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  return {
    draw({ g, w, h, u, pulse, dt, still, show, stack, paint, visible }) {
      // Four tall glass meters across the part of the wall on screen, a glossy floor under them.
      const floor = h * 0.84;
      const sky = g.createLinearGradient(0, 0, 0, floor);
      sky.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.55)));
      sky.addColorStop(1, rgba(mix(paint.deep, paint.ink, 0.45)));
      g.fillStyle = sky;
      g.fillRect(0, 0, w, floor);
      g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.5));
      g.fillRect(0, floor, w, h - floor);

      const edge = w * 0.035;
      const m = Math.max(edge, visible[0] * w + w * 0.025);
      const right = Math.min(w - edge, visible[1] * w - w * 0.025);
      const span = Math.max(w * 0.3, right - m);
      const gap = span * 0.026;
      const tw = (span - 3 * gap) / 4;
      const top = h * 0.07;
      const th = floor - top - h * 0.015;
      const r = Math.min(tw * 0.2, th * 0.18);
      for (let i = 0; i < 4; i++) {
        const [a, b] = TUBE_BANDS[i];
        const fader = show.faders[i] ?? 1;
        // The group's own stems when the page sends them; else its part of the spectrum.
        const sound = stack ? stack.sound[i] : bandLevel(pulse.levels, a, b);
        meters[i] = follow(meters[i], fader * (0.2 + 0.8 * sound), dt, still, 0.06, 0.4);
        caps[i] = still ? meters[i] : Math.max(meters[i], caps[i] - 0.25 * dt);
      }
      // Each tube in its group's color: dimmer at rest, full in focus, the others a little down.
      const colorOf = (i: number): Rgb => (stack ? hex(stack.colors[i]) : paint.glow);
      const shadeOf = (i: number) => (stack ? 0.45 + 0.55 * Math.min(1, stack.light[i]) : 1);
      const tube = (i: number, reflection: boolean) => {
        const x = m + i * (tw + gap);
        const c = colorOf(i);
        const k = shadeOf(i);
        const focus = stack?.focus[i] ?? 0;
        panel(g, x, top, tw, th, r);
        g.fillStyle = rgba(c, 0.06 + 0.06 * focus);
        g.fill();
        g.save();
        panel(g, x, top, tw, th, r);
        g.clip();
        // The liquid: the skin's color, lighter at the surface. White is kept for the peak line.
        const level = meters[i] * th;
        const surface = top + th - level;
        const liquid = g.createLinearGradient(0, surface, 0, top + th);
        const dark: Rgb = [0, 0, 0];
        liquid.addColorStop(0, rgba(mix(mix(c, [255, 255, 255], 0.35), dark, 1 - k)));
        liquid.addColorStop(0.06, rgba(mix(c, dark, 1 - k)));
        liquid.addColorStop(1, rgba(mix(mix(c, paint.deep, 0.6), dark, 1 - k)));
        g.fillStyle = liquid;
        g.fillRect(x, surface, tw, level);
        // Scale ticks etched in the glass.
        g.fillStyle = rgba(paint.ink, 0.5);
        for (let k = 1; k < 10; k++) g.fillRect(x + tw * 0.08, top + (th * k) / 10, tw * (k % 5 ? 0.1 : 0.2), Math.max(1, h * 0.004));
        g.fillStyle = rgba(paint.peak, 0.95);
        g.fillRect(x, top + th - caps[i] * th - h * 0.005, tw, Math.max(2, h * 0.01));
        g.restore();
        if (reflection) return;
        // Glass: a soft shine down one side, a thin rim in the skin's light color.
        const shine = g.createLinearGradient(x, 0, x + tw, 0);
        shine.addColorStop(0, rgba(paint.lit, 0));
        shine.addColorStop(0.12, rgba(paint.lit, 0.22));
        shine.addColorStop(0.3, rgba(paint.lit, 0.02));
        shine.addColorStop(1, rgba(paint.lit, 0));
        panel(g, x + tw * 0.05, top + r * 0.4, tw * 0.9, th - r * 0.8, r * 0.8);
        g.fillStyle = shine;
        g.fill();
        g.lineWidth = Math.max(1, h * (0.006 + 0.006 * focus));
        g.strokeStyle = rgba(mix(paint.lit, c, 0.5 + 0.5 * focus), 0.55 + 0.4 * focus);
        panel(g, x, top, tw, th, r);
        g.stroke();
      };
      for (let i = 0; i < 4; i++) tube(i, false);
      // The mirror image on the glossy floor, short and fading.
      g.save();
      g.beginPath();
      g.rect(0, floor, w, h - floor);
      g.clip();
      g.translate(0, floor * 2);
      g.scale(1, -1);
      g.globalAlpha = 0.22;
      for (let i = 0; i < 4; i++) tube(i, true);
      g.restore();
      const fadeOut = g.createLinearGradient(0, floor, 0, h);
      fadeOut.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.6), 0.2));
      fadeOut.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.6), 1));
      g.fillStyle = fadeOut;
      g.fillRect(0, floor, w, h - floor);
      // Names inside the glass, near the foot, over the liquid's dark end.
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      const names = show.faderNames ?? ['Workflow', 'Frontend', 'Backend', 'Automation'];
      for (let i = 0; i < 4; i++) {
        label(g, names[i] ?? '', m + i * (tw + gap) + tw / 2, top + th - h * 0.05, Math.min(u * 0.075, tw * 0.16), rgba(paint.peak));
      }
      g.textAlign = 'left';
    },
  };
}

// ---------------------------------------------------------------------------
// 5. About 2014, flat: a flat color field, one sharp waveform, a playhead and
// four markers, the four steps of a project. One pass is four bars; the wave
// fills in with the music as the playhead crosses it.

const FLAT_COLUMNS = 160;
const FLAT_BEATS = 16;

function flatEra(): EraPainter {
  const env = new Float32Array(FLAT_COLUMNS);
  for (let i = 0; i < FLAT_COLUMNS; i++) {
    env[i] = 0.2 + 0.7 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.053)) * (0.6 + 0.4 * ((i % 8) < 2 ? 1 : 0.5));
  }
  let level = 0.4;
  return {
    draw({ g, w, h, u, pulse, dt, still, show, paint }) {
      // A near-black field, so the wall reads as a picture in the dark and not a blue slab.
      g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.3));
      g.fillRect(0, 0, w, h);
      const m = w * 0.06;
      const span = w - m * 2;
      const mid = h * 0.42;
      const amp = Math.min(h * 0.24, u * 0.5);
      const at = ((pulse.beat % FLAT_BEATS) + FLAT_BEATS) % FLAT_BEATS / FLAT_BEATS;
      const head = Math.floor(at * FLAT_COLUMNS);
      level = follow(level, pulse.level, dt, still, 0.03, 0.12);
      if (!still) env[head] = clamp01(0.1 + 0.45 * level ** 2 + 0.45 * pulse.kick + 0.25 * bandLevel(pulse.levels, 0.5, 1));
      const wave = () => {
        g.beginPath();
        for (let i = 0; i < FLAT_COLUMNS; i++) g.lineTo(m + (i / (FLAT_COLUMNS - 1)) * span, mid - env[i] * amp);
        for (let i = FLAT_COLUMNS - 1; i >= 0; i--) g.lineTo(m + (i / (FLAT_COLUMNS - 1)) * span, mid + env[i] * amp * 0.6);
        g.closePath();
      };
      const px = m + at * span;
      g.save();
      g.beginPath();
      g.rect(px, 0, w - px, h);
      g.clip();
      wave();
      g.fillStyle = rgba(mix(paint.ink, paint.glow, 0.4));
      g.fill();
      g.restore();
      g.save();
      g.beginPath();
      g.rect(0, 0, px, h);
      g.clip();
      wave();
      g.fillStyle = rgba(paint.glow);
      g.fill();
      g.restore();
      // Playhead.
      const line = Math.max(2, Math.round(h * 0.008));
      g.fillStyle = rgba(paint.peak);
      g.fillRect(Math.round(px - line / 2), mid - amp - h * 0.06, line, amp * 1.6 + h * 0.08);
      g.fillStyle = rgba(paint.accent);
      g.fillRect(Math.round(px - line * 2.5), mid - amp - h * 0.09, line * 5, line * 4);
      // Four markers: the steps, one bar each.
      const steps = show.steps ?? ['Understand', 'Evaluate', 'Prioritize', 'Deliver'];
      const base = h * 0.8;
      const size = Math.min(u * 0.055, span / 4 / 3);
      // Room for every step's name beside its marker? If not, only the current one, underneath.
      const roomy = span / 4 > size * 9;
      g.textBaseline = 'middle';
      for (let k = 0; k < 4; k++) {
        const x = m + (k / 4) * span;
        const active = at >= k / 4 && at < (k + 1) / 4;
        // The active marker is the one peak on this wall: white. The rest in the skin's light color.
        g.fillStyle = rgba(paint.lit, active ? 1 : 0.55);
        g.fillRect(x, mid + amp * 0.7, Math.max(1, line / 2), base - mid - amp * 0.7 - size);
        g.beginPath();
        g.arc(x + size * 0.5, base, size * 0.95, 0, Math.PI * 2);
        if (active) {
          g.fillStyle = rgba(paint.peak);
          g.fill();
        }
        else {
          g.lineWidth = Math.max(1, line / 2);
          g.strokeStyle = rgba(paint.lit, 0.7);
          g.stroke();
        }
        g.textAlign = 'center';
        label(g, String(k + 1), x + size * 0.5, base + size * 0.05, size, rgba(active ? paint.ink : paint.lit), 600);
        g.textAlign = 'left';
        if (roomy) label(g, steps[k] ?? '', x + size * 1.9, base + size * 0.05, size, rgba(active ? paint.peak : paint.lit, active ? 1 : 0.75), active ? 600 : 400);
        else if (active) label(g, steps[k] ?? '', m, base + size * 2.4, size, rgba(paint.peak), 600);
      }
      g.textBaseline = 'alphabetic';
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Today: smooth full-resolution ribbons of light and flowing particles.
// Particles leaving the picture are reported, so the room can carry them on.

const STRANDS = 28;
const SPARKS = 260;
/** Light rays across the wall: the spectrum, bass on the left, highs on the right. */
const RAYS = 72;

function flowEra(): EraPainter {
  let low = 0.3;
  let middle = 0.3;
  let high = 0.3;
  let level = 0.3;
  let time = 0;
  let seed = 7;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rays = new Float32Array(RAYS);
  const sparks = Array.from({ length: SPARKS }, () => ({ x: random(), y: random(), life: random() * 2, speed: 0.5 + random() }));
  /** The strands' shared flow: a height on the wall at x for strand row j. */
  const strandY = (x: number, j: number, h: number, swing: number) =>
    h * (0.08 + 0.84 * (j / (STRANDS - 1)))
    + swing * Math.sin(x * (2.2 + 0.4 * Math.sin(j * 0.7)) + time * (0.8 + 0.03 * j) + j * 0.45)
    + swing * 0.45 * Math.sin(x * 5.3 - time * 1.3 + j * 1.1);
  return {
    draw({ g, w, h, pulse, dt, still, paint, exits }) {
      // Smooth, never blinking: fast enough to follow the music, too slow to flash.
      low = follow(low, bandLevel(pulse.levels, 0, 0.12), dt, still, 0.1, 0.45);
      middle = follow(middle, bandLevel(pulse.levels, 0.12, 0.5), dt, still, 0.1, 0.45);
      high = follow(high, bandLevel(pulse.levels, 0.5, 1), dt, still, 0.08, 0.35);
      level = follow(level, pulse.level, dt, still, 0.15, 0.6);
      time = still ? 12 : time + dt * (0.45 + 0.6 * level);

      const back = g.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.7)));
      back.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.35)));
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';

      // The spectrum as light rays rising across the whole wall, soft at the top.
      const rw = w / RAYS;
      for (let i = 0; i < RAYS; i++) {
        const band = (i / RAYS) * 0.92;
        rays[i] = follow(rays[i], bandLevel(pulse.levels, band, band + 0.92 / RAYS), dt, still, 0.07, 0.35);
        const v = rays[i];
        const top = h * (1 - (0.22 + 0.76 * v));
        const ray = g.createLinearGradient(0, top, 0, h);
        ray.addColorStop(0, rgba(v > 0.85 ? paint.peak : paint.lit, 0));
        ray.addColorStop(0.08, rgba(v > 0.85 ? paint.peak : paint.lit, 0.55 * v));
        ray.addColorStop(0.45, rgba(paint.glow, 0.35 + 0.25 * v));
        ray.addColorStop(1, rgba(paint.glow, 0.12));
        g.fillStyle = ray;
        g.fillRect(i * rw + rw * 0.18, top, rw * 0.64, h - top);
      }

      // Bass: an aurora rising from the floor of the picture, three curtains deep.
      for (let k = 0; k < 3; k++) {
        const rise = h * (0.3 + 0.45 * low) * (1 - k * 0.2);
        const curtain = g.createLinearGradient(0, h - rise, 0, h);
        const color = k === 1 ? paint.lit : paint.glow;
        curtain.addColorStop(0, rgba(color, 0));
        curtain.addColorStop(0.55, rgba(color, 0.16 + 0.2 * low));
        curtain.addColorStop(1, rgba(color, 0.3 + 0.25 * low));
        g.fillStyle = curtain;
        g.beginPath();
        g.moveTo(0, h);
        for (let s = 0; s <= 48; s++) {
          const x = s / 48;
          const crest = h - rise * (0.75 + 0.25 * Math.sin(x * (3 + k) + time * (0.6 + 0.2 * k) + k * 2));
          g.lineTo(x * w, crest);
        }
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      }

      // Mids: a dense field of strands across the whole wall, swinging wider as the mids rise.
      const swing = h * (0.015 + 0.09 * middle);
      const steps = 96;
      for (let j = 0; j < STRANDS; j++) {
        const lift = 1 - Math.abs(j / (STRANDS - 1) - 0.55) * 1.2;
        const core = j % 7 === 3;
        g.lineWidth = Math.max(1, h * (core ? 0.009 : 0.005));
        g.strokeStyle = rgba(core || j % 3 === 0 ? paint.lit : paint.glow, (core ? 0.35 : 0.2) + (0.4 * middle) * (0.5 + 0.5 * lift));
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = s / steps;
          const y = strandY(x * Math.PI * 2, j, h, swing);
          if (s === 0) g.moveTo(0, y);
          else g.lineTo(x * w, y);
        }
        g.stroke();
      }

      // Highs: sparks riding the strands, brighter and faster with the highs; the hottest go white.
      const r = Math.max(1, h * 0.005);
      for (const p of sparks) {
        if (!still) {
          p.x += dt * p.speed * (0.04 + 0.2 * high);
          p.life += dt;
        }
        const j = (p.y * (STRANDS - 1)) | 0;
        const y = strandY(p.x * Math.PI * 2, j, h, swing) / h;
        if (p.x > 1) {
          if (exits.length < 48) exits.push({ u: 1, v: clamp01(y), dx: 0.3 * p.speed, dy: (random() - 0.5) * 0.2 });
          p.x = 0;
          p.y = random();
          p.life = 0;
          continue;
        }
        const twinkle = 0.5 + 0.5 * Math.sin(p.life * 7 + p.speed * 20);
        const a = Math.min(1, p.life * 2) * (0.2 + 0.8 * high) * (0.4 + 0.6 * twinkle);
        g.fillStyle = rgba(twinkle > 0.85 && high > 0.45 ? paint.peak : paint.lit, a);
        g.beginPath();
        g.arc(p.x * w, y * h, r * (1 + 1.4 * high), 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    },
  };
}

// ---------------------------------------------------------------------------

export class LedScreen {
  /** The picture. The club uploads it to the wall; the 2D fallback draws it. */
  readonly canvas: HTMLCanvasElement;
  /** The era showing now, as an index into ERAS. */
  index = 0;
  /** Particles that left the picture since the host last emptied this. */
  readonly exits: Exit[] = [];
  /** How much the picture lights the room: 0 to 1, smoothed. */
  spill = 0;
  /** The part of the wall on screen, 0 to 1 across. The host sets it as the camera moves. */
  visible: [number, number] = [0, 1];
  private readonly g: Ctx;
  private wanted = 0;
  private lastChange = -Infinity;
  private lastBeat = NaN;
  private show: ShowState = { disc: null, faders: [1, 1, 1, 1] };
  private stack: StackLights | null = null;
  private paint = paintOf(COBALT);
  private readonly painters: EraPainter[] = [matrixEra(), pixelEra(), playerEra(), glassEra(), flatEra(), flowEra()];
  // The mosaic between eras: a frozen copy of the old picture, the new one
  // drawn aside, and both shrunk to one pixel a block.
  private readonly old = document.createElement('canvas');
  private readonly next = document.createElement('canvas');
  private readonly oldSmall = document.createElement('canvas');
  private readonly nextSmall = document.createElement('canvas');
  private morph = 1;
  private oldDirty = false;
  /** Pausing: the music as it was when it stopped, for the still picture the wall settles on. */
  private restPulse: Pulse | null = null;
  private lastRest = 0;
  /** At rest, the still picture is drawn once and held (some eras sparkle at random even when still);
   * it is drawn again when the era, the skin, the show or the size changes. */
  private held = -1;

  constructor(width = WALL_WIDTH, height = WALL_HEIGHT) {
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d')!;
    this.resize(width, height);
  }

  get era(): EraId {
    return ERAS[this.index].id;
  }

  resize(width: number, height: number) {
    const w = Math.max(16, Math.round(width));
    const h = Math.max(16, Math.round(height));
    if (w === this.canvas.width && h === this.canvas.height) return;
    for (const c of [this.canvas, this.old, this.next]) {
      c.width = w;
      c.height = h;
    }
    this.held = -1;
    this.painters.forEach((p) => p.resize?.(w, h));
  }

  setSkin(skin: Skin) {
    this.paint = paintOf(skin);
    this.held = -1;
  }

  /** The section the camera is at, 0 to 5. The era follows on a beat. */
  setSection(index: number) {
    this.wanted = Math.min(ERAS.length - 1, Math.max(0, Math.round(index)));
  }

  setShow(show: ShowState) {
    this.show = show;
    this.held = -1;
  }

  /** The Stack groups' colors, light and focus, for the meters. A held (paused) picture redraws when they change. */
  setStack(stack: StackLights) {
    const last = this.stack;
    this.stack = stack;
    if (this.held >= 0 && (!last || stack.light.some((v, i) => Math.abs(v - last.light[i]) > 0.01) || stack.focus.some((v, i) => Math.abs(v - last.focus[i]) > 0.01))) this.held = -1;
  }

  /**
   * `still`: reduced motion, a still frame. `rest`: how far the scene has come to rest since the
   * music was paused, 0 to 1. Pausing, the wall cross-fades from whatever it showed (mid-change
   * included) to its era's composed still frame, drawn with the music as it was when it stopped,
   * and holds it; a new section's era shows at once, also still. Playing again, it carries on live
   * from that picture.
   */
  update(pulse: Pulse, dt: number, still: boolean, rest = 0): boolean {
    let drew = true;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const beat = Math.floor(pulse.beat);
    const onBeat = beat !== this.lastBeat;
    this.lastBeat = beat;
    const settling = rest > 0 && rest >= this.lastRest && !still;
    if (settling && !this.restPulse) {
      // The picture as it is now, to fade from; and the levels that made it.
      this.old.getContext('2d')!.drawImage(this.canvas, 0, 0);
      this.oldDirty = true;
      this.restPulse = { ...pulse, levels: pulse.levels.slice(), bands: pulse.bands.slice(), wave: pulse.wave.slice(), kick: 0 };
      this.morph = 1;
    }
    if (!settling) {
      this.restPulse = null;
      this.held = -1;
    }
    this.lastRest = rest;
    const resting = rest > 0.99;
    // A still frame (reduced motion) changes at once; otherwise on a beat, spaced out.
    if (this.wanted !== this.index && (still || resting || (onBeat && Math.abs(beat - this.lastChange) >= ERA_GAP))) {
      if (!still && !resting) {
        this.old.getContext('2d')!.drawImage(this.canvas, 0, 0);
        this.oldDirty = true;
        this.morph = 0;
      }
      if (resting) this.morph = 1;
      this.index = this.wanted;
      this.lastChange = still || resting ? -Infinity : beat;
    }
    if (still) this.morph = 1;
    const frame: Frame = { g: this.g, w, h, u: Math.min(h, w / 2.2), pulse, dt, still, show: this.show, stack: this.stack, paint: this.paint, exits: this.exits, visible: this.visible };
    if (this.restPulse) {
      frame.pulse = this.restPulse;
      frame.dt = 0;
      frame.still = true;
      const k = rest * rest * (3 - 2 * rest);
      // On black: eras that leave trails would otherwise keep a ghost of the picture before.
      const clean = (g: Ctx) => {
        g.globalAlpha = 1;
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, h);
      };
      if (k >= 1 || resting) {
        if (this.held !== this.index) {
          clean(this.g);
          this.painters[this.index].draw(frame);
        } else drew = false;
        this.held = this.index;
      } else {
        const next = this.next.getContext('2d')!;
        clean(next);
        frame.g = next;
        this.painters[this.index].draw(frame);
        const g = this.g;
        g.globalAlpha = 1;
        g.drawImage(this.old, 0, 0);
        g.globalAlpha = k;
        g.drawImage(this.next, 0, 0);
        g.globalAlpha = 1;
      }
    } else if (this.morph >= 1) {
      this.painters[this.index].draw(frame);
    } else {
      this.morph = Math.min(1, this.morph + dt / MORPH);
      frame.g = this.next.getContext('2d')!;
      this.painters[this.index].draw(frame);
      this.mosaic(this.morph);
    }
    if (this.exits.length > 64) this.exits.splice(0, this.exits.length - 64);
    const goal = this.era === 'flow' && this.morph >= 1 ? 0.35 + 0.65 * pulse.level : 0;
    this.spill = follow(this.spill, goal, dt, still, 0.4, 0.8);
    /** False when the held picture stood as it was: nothing to upload. */
    return drew;
  }

  /** The old picture breaks into blocks; the new one forms from blocks. */
  private mosaic(t: number) {
    const g = this.g;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const tile = Math.max(6, Math.round(Math.min(w, h) / 11));
    const cols = Math.ceil(w / tile);
    const rows = Math.ceil(h / tile);
    for (const [c, from] of [[this.oldSmall, this.old], [this.nextSmall, this.next]] as const) {
      const fresh = c.width === cols && c.height === rows;
      if (!fresh) {
        c.width = cols;
        c.height = rows;
      }
      // The old picture is frozen: shrink it once per change. The new one moves.
      if (from === this.old && fresh && !this.oldDirty) continue;
      const cg = c.getContext('2d')!;
      cg.imageSmoothingEnabled = true;
      cg.drawImage(from, 0, 0, cols, rows);
    }
    this.oldDirty = false;
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        // Each block has its own moment, spread over the first 70% of the change.
        const n = Math.sin((x * 12.9898 + y * 78.233) * 1.7) * 43758.5453;
        const start = (n - Math.floor(n)) * 0.7;
        const s = clamp01((t - start) / 0.3);
        const dx = x * tile;
        const dy = y * tile;
        if (s <= 0) g.drawImage(this.old, dx, dy, tile, tile, dx, dy, tile, tile);
        else if (s >= 1) g.drawImage(this.next, dx, dy, tile, tile, dx, dy, tile, tile);
        else {
          // Broken up: the block's flat average, old giving way to new.
          g.globalAlpha = 1;
          g.drawImage(this.oldSmall, x, y, 1, 1, dx, dy, tile, tile);
          g.globalAlpha = s;
          g.drawImage(this.nextSmall, x, y, 1, 1, dx, dy, tile, tile);
          g.globalAlpha = 1;
        }
      }
    }
    g.imageSmoothingEnabled = true;
    if (t >= 1) g.drawImage(this.next, 0, 0);
  }
}
