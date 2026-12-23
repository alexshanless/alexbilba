import { BAND_COUNT, WAVE_SIZE, setClock, type Pulse, type PulseDriver } from './pulse';

// Stand-in for the audio engine until there is sound: a 118 BPM clock with
// made-up frequency bands shaped like the prototype loop (four-on-the-floor kick,
// offbeat open hats, a chord change every bar).

const CHORD_SHAPES = [
  [0.9, 0.5, 0.7, 0.4],
  [0.6, 0.9, 0.4, 0.7],
  [0.8, 0.4, 0.9, 0.5],
  [0.5, 0.7, 0.6, 0.9],
];

export class FakeClock implements PulseDriver {
  private start: number | null = null;
  /** When set, the clock holds this beat: a still frame for reduced motion. */
  frozenBeat: number | null = null;

  update(pulse: Pulse, nowSeconds: number) {
    if (this.start === null) this.start = nowSeconds;
    const seconds = this.frozenBeat === null
      ? nowSeconds - this.start
      : (this.frozenBeat * 60) / pulse.bpm;
    setClock(pulse, seconds);
    pulse.running = true;

    const { beat, kick, bands, wave } = pulse;
    const sixteenth = (beat * 4) % 1;
    const offbeat = Math.abs(beat % 1 - 0.5) < 0.125;
    const hat = Math.exp(-sixteenth * 6) * (offbeat ? 1 : 0.45);
    const chord = CHORD_SHAPES[pulse.bar % 4];

    let sum = 0;
    for (let i = 0; i < BAND_COUNT; i++) {
      const f = i / (BAND_COUNT - 1);
      let v: number;
      if (f < 0.18) v = 0.3 + 0.65 * kick * (1 - f * 2);
      else if (f < 0.7) {
        const shape = chord[i % 4];
        v = 0.22 + 0.4 * shape * (0.7 + 0.3 * Math.sin(beat * 0.5 + i)) + 0.12 * kick;
      } else v = 0.15 + 0.5 * hat * (0.6 + 0.4 * ((i * 7) % 5) / 4);
      v = Math.min(1, Math.max(0, v));
      bands[i] = v;
      sum += v;
    }
    pulse.level = sum / BAND_COUNT;

    const bassHz = 2 + (pulse.bar % 4);
    for (let i = 0; i < WAVE_SIZE; i++) {
      const x = i / WAVE_SIZE;
      wave[i] = 0.55 * kick * Math.sin(x * Math.PI * 2 * bassHz + beat * 6)
        + 0.25 * Math.sin(x * Math.PI * 2 * 11 + beat * 3)
        + 0.1 * hat * Math.sin(x * Math.PI * 2 * 37);
    }
  }
}
