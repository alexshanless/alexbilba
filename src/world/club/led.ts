import { BAND_COUNT, WAVE_SIZE, type Pulse } from '../../pulse/pulse';

// The LED wall's picture: a grid of dots, drawn on the CPU each frame and
// shown by a shader as round LEDs. Four modern takes on 2000s car stereo
// displays, changing every 8 bars, on the bar line.
//
// Flash safety: every dot rises fast and falls slowly (phosphor persistence),
// so the picture changes smoothly and no large area blinks.

export const COLS = 96;
export const ROWS = 34;
export const MODES = ['spectrum', 'ribbon', 'rings', 'radial'] as const;
export type LedMode = (typeof MODES)[number];

/** Bars between display changes. */
const BARS_PER_MODE = 8;
/** How fast a lit dot fades, intensity per second. */
const FADE = 3.2;
const SPECTRUM_COLUMNS = 24;
const CAP_FALL = 9; // rows per second

export class LedScreen {
  /** Two bytes per dot: intensity, peak highlight. Uploaded as an RG texture. */
  readonly data = new Uint8Array(COLS * ROWS * 2);
  mode: LedMode = 'spectrum';
  private readonly glow = new Float32Array(COLS * ROWS);
  private readonly peak = new Float32Array(COLS * ROWS);
  private readonly target = new Float32Array(COLS * ROWS);
  private readonly targetPeak = new Float32Array(COLS * ROWS);
  private readonly bars = new Float32Array(SPECTRUM_COLUMNS);
  private readonly caps = new Float32Array(SPECTRUM_COLUMNS);
  private readonly radial = new Float32Array(BAND_COUNT);
  private waveGain = 0.2;

  update(pulse: Pulse, dt: number, still: boolean) {
    this.mode = MODES[Math.floor(pulse.bar / BARS_PER_MODE) % MODES.length];
    this.target.fill(0);
    this.targetPeak.fill(0);
    if (this.mode === 'spectrum') this.spectrum(pulse, dt, still);
    else if (this.mode === 'ribbon') this.ribbon(pulse);
    else if (this.mode === 'rings') this.rings(pulse);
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
}
