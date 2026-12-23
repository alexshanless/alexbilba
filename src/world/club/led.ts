import { BAND_COUNT, WAVE_SIZE, type Pulse } from '../../pulse/pulse';
import type { ShowState } from '../types';

// The LED wall's picture: a grid of dots, drawn on the CPU each frame and
// shown by a shader as round LEDs (or by the 2D fallback as squares). Each
// section has its own scene, after the prototype's dot-matrix scenes:
//
//   1 Intro      spectrum with falling peak caps
//   2 BuildCore  a building rising a block per beat, with a tower crane
//   3 Projects   the loaded CD, huge and spinning (four small ones when none is)
//   4 Stack      four level meters that follow the faders
//   5 Approach   the live waveform ribbon
//   6 Contact    the full show: the displays rotate every 4 bars
//
// Scene changes land on a beat, and at most one every SCENE_GAP beats, so
// scrolling fast past the stops cannot flash the wall.
// Flash safety: every dot rises fast and falls slowly (phosphor persistence),
// so the picture changes smoothly and no large area blinks.

export const COLS = 96;
export const ROWS = 34;
export const SCENES = ['spectrum', 'crane', 'disc', 'levels', 'ribbon', 'show'] as const;
export type LedScene = (typeof SCENES)[number];
/** The displays the Contact show rotates through. */
export const SHOW = ['spectrum', 'ribbon', 'rings', 'radial'] as const;
export type ShowMode = (typeof SHOW)[number];

/** Bars per display in the Contact show. */
const BARS_PER_SHOW = 4;
/** Fewest beats between two scene changes. */
const SCENE_GAP = 2;
/** How fast a lit dot fades, intensity per second. */
const FADE = 3.2;
const SPECTRUM_COLUMNS = 24;
const CAP_FALL = 9; // rows per second

// A 3 by 5 dot font for the wall's labels. Each glyph is five rows of three bits.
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
/** Dots a label takes across: 4 a character, less the last gap. */
export const textWidth = (text: string) => Math.max(0, text.length * 4 - 1);

/** Short meter labels for the four stack groups. */
const LEVEL_LABELS = ['FLOW', 'FRONT', 'BACK', 'GLUE'];
/** Which spectrum bands each stack group's meter listens to, as fractions of the range. */
const LEVEL_BANDS: [number, number][] = [[0, 0.08], [0.45, 0.8], [0.04, 0.18], [0.2, 0.45]];

export class LedScreen {
  /** Two bytes per dot: intensity, peak highlight. Uploaded as an RG texture. */
  readonly data = new Uint8Array(COLS * ROWS * 2);
  /** The scene showing now. */
  scene: LedScene = 'spectrum';
  /** In the Contact show, the display showing now. */
  showing: ShowMode = 'spectrum';
  private wanted: LedScene = 'spectrum';
  private lastChange = -Infinity;
  private lastBeat = NaN;
  private show: ShowState = { disc: null, faders: [1, 1, 1, 1] };
  private readonly meters = new Float32Array(4);
  private readonly meterCaps = new Float32Array(4);
  private readonly glow = new Float32Array(COLS * ROWS);
  private readonly peak = new Float32Array(COLS * ROWS);
  private readonly target = new Float32Array(COLS * ROWS);
  private readonly targetPeak = new Float32Array(COLS * ROWS);
  private readonly bars = new Float32Array(SPECTRUM_COLUMNS);
  private readonly caps = new Float32Array(SPECTRUM_COLUMNS);
  private readonly radial = new Float32Array(BAND_COUNT);
  private waveGain = 0.2;

  /** The section the camera is at, 0 to 5. The scene follows on a beat. */
  setSection(index: number) {
    this.wanted = SCENES[Math.min(SCENES.length - 1, Math.max(0, Math.round(index)))];
  }

  setShow(show: ShowState) {
    this.show = show;
  }

  update(pulse: Pulse, dt: number, still: boolean) {
    const beat = Math.floor(pulse.beat);
    const onBeat = beat !== this.lastBeat;
    this.lastBeat = beat;
    // A still frame (reduced motion) changes at once; otherwise on a beat, spaced out.
    if (this.wanted !== this.scene && (still || (onBeat && Math.abs(beat - this.lastChange) >= SCENE_GAP))) {
      this.scene = this.wanted;
      this.lastChange = still ? -Infinity : beat;
    }
    this.target.fill(0);
    this.targetPeak.fill(0);
    let mode: LedScene | ShowMode = this.scene;
    if (mode === 'show') mode = this.showing = SHOW[Math.floor(pulse.bar / BARS_PER_SHOW) % SHOW.length];
    if (mode === 'spectrum') this.spectrum(pulse, dt, still);
    else if (mode === 'crane') this.crane(pulse);
    else if (mode === 'disc') this.disc(pulse);
    else if (mode === 'levels') this.levels(pulse, dt, still);
    else if (mode === 'ribbon') this.ribbon(pulse);
    else if (mode === 'rings') this.rings(pulse);
    else this.radialBars(pulse, dt, still);

    const fade = still ? Infinity : FADE * dt;
    for (let i = 0; i < this.glow.length; i++) {
      this.glow[i] = Math.max(this.target[i], this.glow[i] - fade);
      this.peak[i] = Math.max(this.targetPeak[i], this.peak[i] - fade);
      this.data[i * 2] = Math.round(Math.min(1, this.glow[i]) * 255);
      this.data[i * 2 + 1] = Math.round(Math.min(1, this.peak[i]) * 255);
    }
  }

  private set(x: number, y: number, v: number, peak = 0) {
    const cx = Math.round(x);
    const cy = Math.round(y);
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return;
    const i = cy * COLS + cx;
    if (v > this.target[i]) this.target[i] = v;
    if (peak > this.targetPeak[i]) this.targetPeak[i] = peak;
  }

  /** 1. Dot-matrix spectrum with peak caps that fall back slowly. Row 0 is the top. */
  private spectrum(pulse: Pulse, dt: number, still: boolean) {
    const rise = still ? 1 : 1 - Math.exp(-dt / 0.04);
    const fall = still ? 1 : 1 - Math.exp(-dt / 0.35);
    const capFall = still ? Infinity : CAP_FALL * dt;
    const width = COLS / SPECTRUM_COLUMNS;
    for (let c = 0; c < SPECTRUM_COLUMNS; c++) {
      const band = Math.min(BAND_COUNT - 1, Math.floor((c / SPECTRUM_COLUMNS) * BAND_COUNT));
      const goal = (0.12 + 0.88 * pulse.levels[band]) * (ROWS - 3);
      this.bars[c] += (goal - this.bars[c]) * (goal > this.bars[c] ? rise : fall);
      this.caps[c] = Math.max(this.bars[c] + 1.5, this.caps[c] - capFall);
      const h = Math.round(this.bars[c]);
      const cap = Math.min(ROWS - 1, Math.round(this.caps[c]));
      for (let k = 0; k < width - 1; k++) {
        const x = c * width + k;
        for (let r = 0; r < h; r++) this.set(x, ROWS - 1 - r, 0.55 + 0.45 * (r / ROWS));
        this.set(x, ROWS - 1 - cap, 1, 1);
      }
    }
  }

  /** 2. Waveform ribbon: the live wave and four fading echoes fanned below it. */
  private ribbon(pulse: Pulse) {
    let max = 0;
    for (let i = 0; i < WAVE_SIZE; i++) max = Math.max(max, Math.abs(pulse.wave[i]));
    this.waveGain += (Math.max(0.05, max) - this.waveGain) * 0.05;
    const mid = ROWS / 2;
    for (let echo = 4; echo >= 0; echo--) {
      const v = echo === 0 ? 1 : 0.5 - echo * 0.08;
      const squash = 1 - echo * 0.14;
      let prev = NaN;
      for (let x = 0; x < COLS; x++) {
        // Edges taper to the centre line, like a ribbon held at both ends.
        const taper = Math.sin((x / (COLS - 1)) * Math.PI);
        const s = pulse.wave[Math.floor((x / COLS) * WAVE_SIZE)] / this.waveGain;
        const y = mid - s * taper * squash * (mid - 3) + echo * 1.6;
        // Join neighbouring samples so the line has no gaps.
        const from = Number.isNaN(prev) ? y : prev;
        const lo = Math.min(from, y);
        const hi = Math.max(from, y);
        for (let r = Math.floor(lo); r <= Math.ceil(hi); r++) this.set(x, r, v, echo === 0 ? 0.5 : 0);
        prev = y;
      }
    }
  }

  /** 3. Expanding rings: one leaves the centre every two beats (one a beat flashed too often). */
  private rings(pulse: Pulse) {
    const cx = (COLS - 1) / 2;
    const cy = (ROWS - 1) / 2;
    const phase = (pulse.beat / 2) % 1;
    const core = 2 + 1.2 * pulse.kick;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const d = Math.hypot(x - cx, y - cy);
        let v = d <= core ? 1 : 0;
        for (let k = 0; k < 4; k++) {
          const r = (phase + k) * 15;
          const edge = Math.abs(d - r);
          if (edge < 1.1) v = Math.max(v, 0.8 * (1 - r / 60) * (1 - edge / 1.1));
        }
        if (v > 0) this.set(x, y, v, d <= core ? 0.8 : 0);
      }
    }
  }

  /** 4. Radial bars around a slowly turning ring, peak dots at the tips. */
  private radialBars(pulse: Pulse, dt: number, still: boolean) {
    const rise = still ? 1 : 1 - Math.exp(-dt / 0.04);
    const fall = still ? 1 : 1 - Math.exp(-dt / 0.35);
    for (let i = 0; i < BAND_COUNT; i++) {
      const goal = pulse.levels[i];
      this.radial[i] += (goal - this.radial[i]) * (goal > this.radial[i] ? rise : fall);
    }
    const cx = (COLS - 1) / 2;
    const cy = (ROWS - 1) / 2;
    const inner = 5;
    const reach = 11.5;
    const turn = (pulse.beat / 64) * Math.PI * 2;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < inner - 1 || d > inner + reach + 1.5) continue;
        let a = Math.atan2(y - cy, x - cx) - turn;
        a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const slot = (a / (Math.PI * 2)) * BAND_COUNT;
        const bar = Math.floor(slot);
        if (Math.abs(slot - bar - 0.5) > 0.32) continue;
        // Mirror the bands so low notes sit at both sides.
        const band = bar < BAND_COUNT / 2 ? bar * 2 : (BAND_COUNT - 1 - bar) * 2 + 1;
        const len = 1 + this.radial[Math.min(BAND_COUNT - 1, band)] * reach;
        if (d < inner - 0.5) this.set(x, y, 0.35);
        else if (d <= inner + len) this.set(x, y, 0.6 + 0.4 * ((d - inner) / reach));
        else if (d <= inner + len + 1.2) this.set(x, y, 1, 1);
      }
    }
  }

  private text(label: string, x: number, y: number, v: number, peak = 0) {
    let cx = Math.round(x);
    for (const ch of label.toUpperCase()) {
      const rows = GLYPHS[ch] ?? GLYPHS[' '];
      rows.forEach((bits, r) => {
        for (let k = 0; k < 3; k++) if (bits & (4 >> k)) this.set(cx + k, y + r, v, peak);
      });
      cx += 4;
    }
  }

  private rect(x: number, y: number, w: number, h: number, v: number, peak = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v, peak);
  }

  /** 2. BuildCore: one block lands on each beat; the crane's hook brings the next one down. */
  private crane(pulse: Pulse) {
    const ground = ROWS - 2;
    const cols = 6;
    const floors = 7;
    const bw = 5;
    const bh = 3;
    const x0 = 22;
    const count = cols * floors;
    const n = Math.floor(pulse.beat) % (count + 4);
    const placed = Math.min(n, count);
    this.rect(0, ground + 1, COLS, 1, 0.45);
    for (let i = 0; i < placed; i++) {
      const fx = x0 + (i % cols) * (bw + 1);
      const fy = ground - bh * (1 + Math.floor(i / cols)) + 1;
      // The newest block is the bright one; lit windows in a fixed pattern.
      const newest = i === placed - 1 && n <= count;
      this.rect(fx, fy, bw, bh - 1, newest ? 1 : 0.55, newest ? 1 : 0);
      if (!newest && (i * 7) % 5 < 2) this.set(fx + 2, fy, 0.9);
    }
    const top = 4;
    const mast = x0 + cols * (bw + 1) + 6;
    for (let y = top; y <= ground; y++) {
      this.set(mast, y, 0.8);
      this.set(mast + 3, y, 0.8);
      this.set(mast + 1 + (y % 2), y, 0.6);
    }
    // Jib, counter jib with its weight, and the cab.
    this.rect(x0 - 5, top, mast - x0 + 19, 1, 0.8);
    this.rect(mast + 9, top + 1, 4, 3, 0.7);
    this.rect(mast + 1, top - 3, 2, 3, 0.8);
    this.set(mast + 1, top + 1, 1, 0.6);
    if (n >= count) return;
    // Trolley and hook: lower the next block to its spot over the beat.
    const f = pulse.beat % 1;
    const hx = x0 + (n % cols) * (bw + 1) + 2;
    const landing = ground - bh * (1 + Math.floor(n / cols)) + 1;
    const hy = top + 1 + (landing - top - 2) * Math.min(1, f * 1.15);
    for (let y = top + 1; y < hy; y++) this.set(hx, y, 0.5);
    this.rect(hx - 2, Math.round(hy), bw, 2, 0.85);
  }

  /** 3. Projects: the loaded disc, huge and spinning, with its name beside it. */
  private disc(pulse: Pulse) {
    const loaded = this.show.disc;
    const spin = (pulse.beat / 4) * Math.PI * 2;
    if (!loaded) {
      // No disc: four small ones, turning slowly, waiting to be picked.
      for (let i = 0; i < 4; i++) this.cd(12 + i * 24, 13, 8, spin * 0.5 + i, 0.6);
      const caption = 'PICK A DISC';
      this.text(caption, (COLS - textWidth(caption)) / 2, ROWS - 7, 0.8);
      return;
    }
    this.cd(23, (ROWS - 1) / 2, 15.5, spin, 1, pulse.kick);
    const label = loaded.label.toUpperCase();
    const words = label.split(' ');
    words.forEach((word, i) => this.text(word, 46, 9 + i * 7, 1, i === 0 ? 1 : 0));
  }

  /** A CD: rim, grooves, a label ring, the hole and two reflections that turn with it. */
  private cd(cx: number, cy: number, r: number, angle: number, v: number, kick = 0) {
    const hole = r * 0.14;
    const label = r * 0.36;
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r + 0.5 || d < hole) continue;
        let a = Math.atan2(y - cy, x - cx) - angle;
        a = ((a % Math.PI) + Math.PI) % Math.PI;
        // Two opposite light wedges, like a disc catching the room's light.
        const shine = Math.max(0, 1 - Math.abs(a - Math.PI / 2) / 0.32);
        if (d > r - 0.7) this.set(x, y, v);
        else if (d < label) this.set(x, y, d > label - 1 ? 0.95 * v : 0.7 * v, d > label - 1 ? 0.6 + 0.3 * kick : 0);
        else {
          const groove = Math.round(d) % 3 === 0 ? 0.1 : 0;
          this.set(x, y, v * (0.32 + groove + 0.5 * shine), shine > 0.6 ? 0.5 * shine : 0);
        }
      }
    }
  }

  /** 4. Stack: four meters, each as high as its fader lets its part of the mix be. */
  private levels(pulse: Pulse, dt: number, still: boolean) {
    const rise = still ? 1 : 1 - Math.exp(-dt / 0.05);
    const fall = still ? 1 : 1 - Math.exp(-dt / 0.3);
    const capFall = still ? Infinity : CAP_FALL * 0.6 * dt;
    const width = 18;
    const gap = (COLS - width * 4) / 5;
    const floor = ROWS - 8;
    for (let i = 0; i < 4; i++) {
      const [a, b] = LEVEL_BANDS[i];
      const from = Math.floor(a * BAND_COUNT);
      const to = Math.max(from + 1, Math.floor(b * BAND_COUNT));
      let sum = 0;
      for (let k = from; k < to; k++) sum += pulse.levels[k];
      const fader = this.show.faders[i] ?? 1;
      const goal = fader * (0.35 + 0.65 * (sum / (to - from))) * (floor - 1);
      this.meters[i] += (goal - this.meters[i]) * (goal > this.meters[i] ? rise : fall);
      this.meterCaps[i] = Math.max(this.meters[i] + 1, this.meterCaps[i] - capFall);
      const x = Math.round(gap + i * (width + gap));
      const h = Math.round(this.meters[i]);
      // Segmented, like a hardware meter: a dark line every third row.
      for (let r = 0; r < h; r++) if (r % 3 !== 2) this.rect(x, floor - r, width, 1, 0.5 + 0.5 * (r / floor));
      this.rect(x, floor - Math.min(floor - 1, Math.round(this.meterCaps[i])), width, 1, 1, 1);
      const name = LEVEL_LABELS[i];
      this.text(name, x + (width - textWidth(name)) / 2, ROWS - 6, 0.85);
    }
  }
}
