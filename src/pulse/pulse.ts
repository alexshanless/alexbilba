// The one shared beat state. Every visual reads this object; none keeps its own timer.
// One driver writes it once per frame: the fake clock now, the audio engine later.
// It is a plain mutable object, not React state, so reading it every frame costs nothing.

export const BAND_COUNT = 32;
export const WAVE_SIZE = 256;

export interface Pulse {
  /** Seconds on the music clock. */
  time: number;
  bpm: number;
  /** Beats since the track started, fractional. */
  beat: number;
  /** Bars since the track started (4 beats each), whole number. */
  bar: number;
  /** 0..1 position inside the current beat. */
  beatPhase: number;
  /** 1 on the kick, decaying toward 0 before the next one. */
  kick: number;
  /** 0..1 raw levels, low frequencies first. Written by the driver. */
  bands: Float32Array;
  /** 0..1 levels with each band stretched to its own recent range, so every
   *  band can use the full height of whatever shows it. Written by normalizeBands. */
  levels: Float32Array;
  /** -1..1 samples of the current waveform. */
  wave: Float32Array;
  /** 0..1 overall loudness. */
  level: number;
  /** Jog wheel offset in beats, positive is forward. 0 unless scratching. */
  scratch: number;
  /** False while paused or before sound starts. Visuals hold still. */
  running: boolean;
  /**
   * 0 while the music plays, easing to 1 within a second of a pause. Anything that moves
   * on its own clock scales its step by (1 - rest); lights dim a little with it.
   */
  rest: number;
}

export interface PulseDriver {
  update(pulse: Pulse, nowSeconds: number): void;
}

export function createPulse(bpm = 118): Pulse {
  return {
    time: 0,
    bpm,
    beat: 0,
    bar: 0,
    beatPhase: 0,
    kick: 0,
    bands: new Float32Array(BAND_COUNT),
    levels: new Float32Array(BAND_COUNT),
    wave: new Float32Array(WAVE_SIZE),
    level: 0,
    scratch: 0,
    running: false,
    rest: 0,
  };
}

/** Fills beat position from a music-clock time. Shared by every driver. */
export function setClock(pulse: Pulse, seconds: number) {
  pulse.time = seconds;
  pulse.beat = Math.max(0, (seconds * pulse.bpm) / 60 + pulse.scratch);
  pulse.bar = Math.floor(pulse.beat / 4);
  pulse.beatPhase = pulse.beat % 1;
  pulse.kick = Math.exp(-pulse.beatPhase * 4.5);
}

/**
 * Stretches each band to its own recent range (auto gain). The range follows
 * new highs and lows at once and relaxes back over a few seconds. Until it has
 * seen any motion (or with dt 0, as in a still frame) it passes values through.
 */
export function createBandNormalizer(relaxPerSecond = 0.12, minRange = 0.12) {
  const lo = new Float32Array(BAND_COUNT).fill(0);
  const hi = new Float32Array(BAND_COUNT).fill(1);
  return function normalizeBands(pulse: Pulse, dt: number) {
    const relax = relaxPerSecond * dt;
    for (let i = 0; i < BAND_COUNT; i++) {
      const v = pulse.bands[i];
      hi[i] = Math.max(v, hi[i] - relax);
      lo[i] = Math.min(v, lo[i] + relax);
      const range = Math.max(minRange, hi[i] - lo[i]);
      pulse.levels[i] = Math.min(1, Math.max(0, (v - lo[i]) / range));
    }
  };
}
