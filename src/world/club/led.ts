import { BAND_COUNT, type Pulse } from '../../pulse/pulse';
import { ERAS, type EraId } from '../eras';
import { COBALT, type Skin } from '../skin';
import type { ShowState } from '../types';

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
  paint: Paint;
  exits: Exit[];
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

// A 3 by 5 dot font for the early eras. Each glyph is five rows of three bits.
const GLYPHS: Record<string, number[]> = {
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2],
  K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2],
  P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2],
  Z: [7, 1, 2, 4, 7], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6],
  4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6], 6: [3, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7],
  9: [7, 5, 7, 1, 6], '.': [0, 0, 0, 0, 2], '-': [0, 0, 7, 0, 0], ' ': [0, 0, 0, 0, 0],
};

/** Calls dot(x, y) for every lit cell of a label in the dot font, in font cells. */
function glyphCells(text: string, dot: (x: number, y: number) => void) {
  let cx = 0;
  for (const ch of text.toUpperCase()) {
    const rows = GLYPHS[ch] ?? GLYPHS[' '];
    rows.forEach((bits, r) => {
      for (let k = 0; k < 3; k++) if (bits & (4 >> k)) dot(cx + k, r);
    });
    cx += 4;
  }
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
      // The top row is the label strip; the bars use the rest.
      const top = 1;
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
        // The top four segments and the caps burn hotter, like the red end of a meter.
        const hot = on === 3 || Math.floor(i / cols) < top + 4;
        g.fillStyle = v <= 0.01 ? off : rgba(mix(paint.dim, hot ? paint.peak : paint.lit, v));
        g.beginPath();
        g.arc(x, y, radius, 0, Math.PI * 2);
        g.fill();
      }
      // The year, on a fine segment strip of its own, like a clock beside the meter.
      const fine = pitch / 7;
      g.fillStyle = rgba(paint.lit);
      glyphCells(ERAS[0].year, (x, y) => g.fillRect(ox + pitch * 0.4 + x * fine, oy + pitch * 0.15 + y * fine, fine * 0.8, fine * 0.8));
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
      // Title in the movie's own font.
      glyphCells(ERAS[1].year, (x, y) => set(2 + x, 1 + y, 3));

      g.fillStyle = rgba(mix(paint.ink, [0, 0, 0], 0.2));
      g.fillRect(0, 0, w, h);
      const ox = (w - cols * pitch) / 2;
      const oy = (h - rows * pitch) / 2;
      const size = pitch * 0.84;
      const shades = [rgba(paint.dim, 0.32), rgba(mix(paint.dim, paint.lit, 0.45)), rgba(paint.lit), rgba(paint.peak)];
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
        tg.strokeStyle = rgba(mix(paint.lit, paint.peak, bars[i]), 0.9);
        tg.beginPath();
        tg.moveTo(cx + cos * ring, cy + sin * ring);
        tg.lineTo(cx + cos * (ring + len), cy + sin * (ring + len));
        tg.stroke();
      }
      const back = g.createRadialGradient(cx, cy, ring * 0.5, cx, cy, Math.max(w, h) * 0.7);
      back.addColorStop(0, rgba(mix(paint.deep, paint.ink, 0.25)));
      back.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.4)));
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
        g.strokeStyle = rgba(paint.lit, 0.7);
        g.beginPath();
        g.arc(0, 0, disc, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      const size = u * 0.075;
      const tx = wide ? cx + ring + reach + w * 0.04 : w * 0.08;
      const ty = wide ? h * 0.46 : cy + ring + reach + size * 2.6;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      label(g, show.disc ? 'Now playing' : 'No disc', tx, ty - size * 1.4, size * 0.6, rgba(paint.lit), 400);
      label(g, show.disc ? show.disc.label : 'Pick a disc', tx, ty, size, rgba(paint.peak));
      g.shadowColor = rgba(paint.lit);
      g.shadowBlur = u * 0.02;
      label(g, ERAS[2].year, u * 0.08, u * 0.11, u * 0.055, rgba(paint.peak), 400);
      g.shadowBlur = 0;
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
  const capsule = (g: Ctx, x: number, y: number, w: number, h: number) => {
    const r = Math.min(w / 2, h / 2);
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  return {
    draw({ g, w, h, u, pulse, dt, still, show, paint }) {
      const floor = h * 0.7;
      const sky = g.createLinearGradient(0, 0, 0, floor);
      sky.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.5)));
      sky.addColorStop(1, rgba(mix(paint.deep, paint.ink, 0.35)));
      g.fillStyle = sky;
      g.fillRect(0, 0, w, floor);
      const ground = g.createLinearGradient(0, floor, 0, h);
      ground.addColorStop(0, rgba(mix(paint.deep, paint.ink, 0.6)));
      ground.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.6)));
      g.fillStyle = ground;
      g.fillRect(0, floor, w, h - floor);

      const tw = Math.min(w * 0.12, h * 0.2);
      const gap = Math.min((w - 4 * tw) / 5, tw * 0.9);
      const left = (w - (4 * tw + 3 * gap)) / 2;
      const top = h * 0.14;
      const th = floor - top - h * 0.02;
      for (let i = 0; i < 4; i++) {
        const [a, b] = TUBE_BANDS[i];
        const fader = show.faders[i] ?? 1;
        meters[i] = follow(meters[i], fader * (0.25 + 0.75 * bandLevel(pulse.levels, a, b)), dt, still, 0.06, 0.4);
        caps[i] = still ? meters[i] : Math.max(meters[i], caps[i] - 0.25 * dt);
      }
      const tube = (i: number, reflection: boolean) => {
        const x = left + i * (tw + gap);
        // Glass body.
        capsule(g, x, top, tw, th);
        g.fillStyle = rgba(paint.lit, 0.1);
        g.fill();
        // The liquid level, clipped to the tube.
        g.save();
        capsule(g, x, top, tw, th);
        g.clip();
        const level = meters[i] * th;
        const liquid = g.createLinearGradient(0, top + th - level, 0, top + th);
        liquid.addColorStop(0, rgba(paint.peak));
        liquid.addColorStop(0.35, rgba(paint.lit));
        liquid.addColorStop(1, rgba(mix(paint.lit, paint.deep, 0.5)));
        g.fillStyle = liquid;
        g.fillRect(x, top + th - level, tw, level);
        g.fillStyle = rgba(paint.peak, 0.9);
        g.fillRect(x, top + th - caps[i] * th - h * 0.006, tw, h * 0.012);
        g.restore();
        if (reflection) return;
        // Shine: a soft band down the left and a bright cap at the top.
        const shine = g.createLinearGradient(x, 0, x + tw, 0);
        shine.addColorStop(0, rgba([255, 255, 255], 0));
        shine.addColorStop(0.18, rgba([255, 255, 255], 0.42));
        shine.addColorStop(0.36, rgba([255, 255, 255], 0.04));
        shine.addColorStop(1, rgba([255, 255, 255], 0));
        capsule(g, x + tw * 0.08, top + tw * 0.12, tw * 0.84, th * 0.88);
        g.fillStyle = shine;
        g.fill();
        g.lineWidth = Math.max(1, h * 0.006);
        g.strokeStyle = rgba(paint.peak, 0.45);
        capsule(g, x, top, tw, th);
        g.stroke();
      };
      for (let i = 0; i < 4; i++) tube(i, false);
      // The mirror image on the glossy floor, fading out.
      g.save();
      g.beginPath();
      g.rect(0, floor, w, h - floor);
      g.clip();
      g.translate(0, floor * 2);
      g.scale(1, -1);
      g.globalAlpha = 0.28;
      for (let i = 0; i < 4; i++) tube(i, true);
      g.restore();
      const fadeOut = g.createLinearGradient(0, floor, 0, floor + h * 0.22);
      fadeOut.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.6), 0));
      fadeOut.addColorStop(1, rgba(mix(paint.ink, [0, 0, 0], 0.6), 1));
      g.fillStyle = fadeOut;
      g.fillRect(0, floor, w, h - floor);
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      const names = show.faderNames ?? ['Workflow', 'Frontend', 'Backend', 'Glue'];
      for (let i = 0; i < 4; i++) {
        label(g, names[i] ?? '', left + i * (tw + gap) + tw / 2, floor + u * 0.11, Math.min(u * 0.06, tw * 0.3), rgba(paint.peak));
      }
      g.textAlign = 'left';
      const year = g.createLinearGradient(0, u * 0.04, 0, u * 0.11);
      year.addColorStop(0, rgba(paint.peak));
      year.addColorStop(1, rgba(paint.lit));
      label(g, ERAS[3].year, u * 0.08, u * 0.1, u * 0.06, '', 600);
      g.fillStyle = year;
      g.fillText(ERAS[3].year, u * 0.08, u * 0.1);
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
      g.fillStyle = rgba(paint.background);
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
      g.fillStyle = rgba(mix(paint.background, paint.lit, 0.55));
      g.fill();
      g.restore();
      g.save();
      g.beginPath();
      g.rect(0, 0, px, h);
      g.clip();
      wave();
      g.fillStyle = rgba(paint.peak);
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
        g.fillStyle = rgba(paint.peak, active ? 1 : 0.55);
        g.fillRect(x, mid + amp * 0.7, Math.max(1, line / 2), base - mid - amp * 0.7 - size);
        g.beginPath();
        g.arc(x + size * 0.5, base, size * 0.95, 0, Math.PI * 2);
        if (active) g.fill();
        else {
          g.lineWidth = Math.max(1, line / 2);
          g.strokeStyle = rgba(paint.peak, 0.7);
          g.stroke();
        }
        g.textAlign = 'center';
        label(g, String(k + 1), x + size * 0.5, base + size * 0.05, size, rgba(active ? paint.background : paint.peak), 600);
        g.textAlign = 'left';
        if (roomy) label(g, steps[k] ?? '', x + size * 1.9, base + size * 0.05, size, rgba(paint.peak, active ? 1 : 0.75), active ? 600 : 400);
        else if (active) label(g, steps[k] ?? '', m, base + size * 2.4, size, rgba(paint.peak), 600);
      }
      g.textBaseline = 'alphabetic';
      label(g, ERAS[4].year, m, u * 0.11, u * 0.05, rgba(paint.peak), 400, 'Michroma');
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Today: smooth full-resolution ribbons of light and flowing particles.
// Particles leaving the picture are reported, so the room can carry them on.

const RIBBONS = 4;
const STRANDS = 9;
const PARTICLES = 170;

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
  const parts = Array.from({ length: PARTICLES }, () => ({ x: random(), y: random(), life: random() }));
  const respawn = (p: { x: number; y: number; life: number }) => {
    p.x = 0.3 + random() * 0.4;
    p.y = 0.3 + random() * 0.4;
    p.life = 0;
  };
  return {
    draw({ g, w, h, u, pulse, dt, still, paint, exits }) {
      low = follow(low, bandLevel(pulse.levels, 0, 0.15), dt, still, 0.12, 0.5);
      middle = follow(middle, bandLevel(pulse.levels, 0.15, 0.5), dt, still, 0.12, 0.5);
      high = follow(high, bandLevel(pulse.levels, 0.5, 1), dt, still, 0.12, 0.5);
      level = follow(level, pulse.level, dt, still, 0.15, 0.6);
      time = still ? 12 : time + dt * (0.35 + 0.5 * level);
      const back = g.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, rgba(mix(paint.ink, [0, 0, 0], 0.45)));
      back.addColorStop(1, rgba(mix(paint.deep, paint.ink, 0.55)));
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const steps = 120;
      g.lineWidth = Math.max(1, h * 0.004);
      for (let k = 0; k < RIBBONS; k++) {
        const color = k % 2 ? paint.peak : paint.lit;
        const swing = h * (0.12 + 0.2 * (k % 2 ? middle : low));
        const width = h * (0.04 + 0.08 * (k % 2 ? high : middle));
        for (let j = 0; j < STRANDS; j++) {
          g.strokeStyle = rgba(color, 0.14 + 0.2 * level);
          g.beginPath();
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const x = u * w;
            const centre = h * (0.5 + (k - 1.5) * 0.06)
              + swing * Math.sin(u * Math.PI * (1.6 + k * 0.35) + time * (0.9 + k * 0.23) + k * 1.7)
              + h * 0.05 * Math.sin(u * 9 - time * 1.4 + k);
            const twist = u * Math.PI * 2.2 + time * (0.6 + 0.1 * k) + k;
            const y = centre + width * Math.cos(twist + (j / STRANDS) * Math.PI);
            if (s === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
      }
      // Particles in a flow field: outward from the middle, curling with the music.
      const speed = 0.05 + 0.22 * level;
      const r = Math.max(1, h * 0.006);
      for (const p of parts) {
        const dx = p.x - 0.5;
        const dy = p.y - 0.5;
        const angle = Math.atan2(dy, dx) + Math.sin(p.y * 6 + time) * 0.9 + Math.cos(p.x * 4 - time * 0.7) * 0.5;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed * 0.6;
        if (!still) {
          p.x += vx * dt;
          p.y += vy * dt;
          p.life += dt;
        }
        if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) {
          if (exits.length < 48) exits.push({ u: clamp01(p.x), v: clamp01(p.y), dx: vx, dy: vy });
          respawn(p);
          continue;
        }
        const a = Math.min(1, p.life * 2) * (0.35 + 0.5 * high);
        g.fillStyle = rgba(paint.peak, a);
        g.beginPath();
        g.arc(p.x * w, p.y * h, r * (1 + 1.5 * level), 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      label(g, ERAS[5].year, u * 0.08, u * 0.1, u * 0.05, rgba(paint.peak), 300);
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
  private readonly g: Ctx;
  private wanted = 0;
  private lastChange = -Infinity;
  private lastBeat = NaN;
  private show: ShowState = { disc: null, faders: [1, 1, 1, 1] };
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
    this.painters.forEach((p) => p.resize?.(w, h));
  }

  setSkin(skin: Skin) {
    this.paint = paintOf(skin);
  }

  /** The section the camera is at, 0 to 5. The era follows on a beat. */
  setSection(index: number) {
    this.wanted = Math.min(ERAS.length - 1, Math.max(0, Math.round(index)));
  }

  setShow(show: ShowState) {
    this.show = show;
  }

  update(pulse: Pulse, dt: number, still: boolean) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const beat = Math.floor(pulse.beat);
    const onBeat = beat !== this.lastBeat;
    this.lastBeat = beat;
    // A still frame (reduced motion) changes at once; otherwise on a beat, spaced out.
    if (this.wanted !== this.index && (still || (onBeat && Math.abs(beat - this.lastChange) >= ERA_GAP))) {
      if (!still) {
        this.old.getContext('2d')!.drawImage(this.canvas, 0, 0);
        this.oldDirty = true;
        this.morph = 0;
      }
      this.index = this.wanted;
      this.lastChange = still ? -Infinity : beat;
    }
    if (still) this.morph = 1;
    const frame: Frame = { g: this.g, w, h, u: Math.min(h, w / 2.2), pulse, dt, still, show: this.show, paint: this.paint, exits: this.exits };
    if (this.morph >= 1) {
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
