import { FakeClock } from '../pulse/fakeClock';
import { setClock, type Pulse, type PulseDriver } from '../pulse/pulse';
import type { AudioEngine } from './engine';

/** Seconds the scene takes to come to rest after a pause. */
const REST = 1;

/**
 * Writes the shared beat state from the audio clock while sound is running.
 * The fake clock keeps the visuals alive only before sound is unlocked or if
 * audio failed. Paused (or hidden), the scene comes to rest: the visual clock
 * slows to a stop over REST seconds and the levels fall away. On play the
 * music comes back on a beat (engine.resumeAt) and the visual clock catches up
 * to it by then, so the first kick lands on both. A frozen beat (reduced
 * motion) always uses the fake clock's still frame, so nothing pulses.
 */
export class AudioPulseDriver implements PulseDriver {
  frozenBeat: number | null = null;
  private readonly fake = new FakeClock();
  private readonly engine: () => AudioEngine | null;
  /** The visual clock, seconds since the music started. */
  private visual = 0;
  private restStart: number | null = null;
  private restFrom = 0;
  private catchup: { audio: number; visual: number; rest: number } | null = null;
  private lastBands = new Float32Array(0);
  private lastWave = new Float32Array(0);
  private lastLevel = 0;

  constructor(engine: () => AudioEngine | null) {
    this.engine = engine;
  }

  /** True when the last update came from the audio clock. */
  live = false;
  /** Visuals at rest while the music plays on (long idle): the room eases to a stop as when paused. */
  sleep = false;

  update(pulse: Pulse, nowSeconds: number) {
    const engine = this.engine();
    // The fake clock: before sound starts, or once the audio is gone for good.
    if (this.frozenBeat !== null || !engine || engine.ctx.state === 'closed') {
      this.live = false;
      pulse.rest = 0;
      this.fake.frozenBeat = this.frozenBeat;
      this.fake.update(pulse, nowSeconds);
      return;
    }
    this.live = engine.running && !this.sleep;
    if (!engine.running || this.sleep) {
      // Paused or hidden: ease to a stop from wherever the picture was.
      if (this.restStart === null) {
        this.restStart = nowSeconds;
        this.restFrom = this.visual;
        this.catchup = null;
        this.lastBands = Float32Array.from(pulse.bands);
        this.lastWave = Float32Array.from(pulse.wave);
        this.lastLevel = pulse.level;
      }
      const u = Math.min(1, (nowSeconds - this.restStart) / REST);
      // Speed falls linearly to zero: distance is the integral of (1 - u).
      this.visual = this.restFrom + REST * (u - (u * u) / 2);
      this.hold(pulse, 1 - u, u);
      pulse.running = false;
      return;
    }
    const audio = Math.max(0, engine.audibleTime(nowSeconds * 1000) - engine.t0);
    if (this.restStart !== null) {
      // Just resumed: catch the visual clock up to the landing beat.
      this.restStart = null;
      this.catchup = { audio, visual: this.visual, rest: pulse.rest };
    }
    engine.sample(pulse, nowSeconds * 1000);
    const landing = engine.resumeAt === null ? null : engine.resumeAt - engine.t0;
    if (this.catchup && landing !== null && audio < landing && landing > this.catchup.audio) {
      const c = this.catchup;
      const f = (audio - c.audio) / (landing - c.audio);
      // Forward only: the visual clock never runs back.
      this.visual = Math.max(this.visual, c.visual + (landing - c.visual) * f);
      setClock(pulse, this.visual);
      pulse.rest = c.rest * (1 - f);
      const k = 1 - pulse.rest;
      pulse.kick *= k;
      pulse.level *= k;
      for (let i = 0; i < pulse.bands.length; i++) pulse.bands[i] *= k;
      for (let i = 0; i < pulse.wave.length; i++) pulse.wave[i] *= k;
      return;
    }
    this.catchup = null;
    this.visual = audio;
    pulse.rest = 0;
  }

  /** The last live levels, scaled by `k`; the clock at the visual time. */
  private hold(pulse: Pulse, k: number, rest: number) {
    setClock(pulse, this.visual);
    pulse.kick *= k;
    pulse.level = this.lastLevel * k;
    for (let i = 0; i < pulse.bands.length; i++) pulse.bands[i] = (this.lastBands[i] ?? 0) * k;
    for (let i = 0; i < pulse.wave.length; i++) pulse.wave[i] = (this.lastWave[i] ?? 0) * k;
    pulse.rest = rest;
  }
}
