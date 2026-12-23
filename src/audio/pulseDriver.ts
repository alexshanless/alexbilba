import { FakeClock } from '../pulse/fakeClock';
import type { Pulse, PulseDriver } from '../pulse/pulse';
import type { AudioEngine } from './engine';

/**
 * Writes the shared beat state from the audio clock while sound is running.
 * Before sound is unlocked, if audio failed, or while paused, the fake clock
 * keeps the visuals alive. A frozen beat (reduced motion) always uses the
 * fake clock's still frame, so nothing pulses.
 */
export class AudioPulseDriver implements PulseDriver {
  frozenBeat: number | null = null;
  private readonly fake = new FakeClock();
  private readonly engine: () => AudioEngine | null;

  constructor(engine: () => AudioEngine | null) {
    this.engine = engine;
  }

  /** True when the last update came from the audio clock. */
  live = false;

  update(pulse: Pulse, nowSeconds: number) {
    const engine = this.engine();
    this.live = this.frozenBeat === null && !!engine?.running;
    if (this.live) {
      engine!.sample(pulse, nowSeconds * 1000);
      return;
    }
    this.fake.frozenBeat = this.frozenBeat;
    this.fake.update(pulse, nowSeconds);
  }
}
