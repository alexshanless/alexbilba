import type { TrackVariant } from '../content/types';
import type { StemOutputs, TrackSource } from './types';

// The placeholder track, ported note for note from reference/prototype.html:
// 118 BPM, a 4-bar chord loop, seven stems. Values are the prototype's.
// Additions: each voice disconnects when it ends, to free the graph sooner,
// and a loaded disc can move the key and change the arp pattern (setVariant).
const DEFAULT_ARP = [0, 2, 1, 3];

const ROOT = [33, 29, 36, 31];
const CHORDS = [[57, 60, 64, 67], [57, 60, 65, 69], [55, 60, 64, 67], [55, 59, 62, 69]];
/** Bass line: sixteenth -> semitones above the bar's root. */
const BASS: Record<number, number> = { 0: 0, 3: 0, 6: 12, 8: 0, 11: 0, 14: 7 };
/** Lead line over the 4-bar loop: sixteenth -> MIDI note. */
const LEAD: Record<number, number> = { 0: 76, 3: 74, 6: 72, 10: 69, 16: 72, 19: 74, 22: 76, 26: 79, 32: 76, 35: 74, 38: 72, 42: 67, 48: 71, 54: 74, 58: 69 };

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class SynthSource implements TrackSource {
  readonly bpm = 118;
  readonly barsPerLoop = 4;
  private ctx!: BaseAudioContext;
  private out!: StemOutputs;
  private noise!: AudioBuffer;
  private t0 = 0;
  private step = 0;
  private running = false;
  private current: TrackVariant | null = null;
  private pending: TrackVariant | null | undefined;

  get variant() {
    return this.pending === undefined ? this.current : this.pending;
  }

  setVariant(variant: TrackVariant | null) {
    // Not running yet (an offline render): from the first note.
    if (!this.running) {
      this.current = variant;
      this.pending = undefined;
    } else this.pending = variant;
  }

  private get sixteenth() {
    return 60 / this.bpm / 4;
  }

  attach(ctx: BaseAudioContext, out: StemOutputs) {
    this.ctx = ctx;
    this.out = out;
    this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  start(when: number) {
    this.t0 = when;
    this.step = 0;
    this.running = true;
  }

  stop() {
    this.running = false;
  }

  pump(until: number) {
    if (!this.running) return;
    const s16 = this.sixteenth;
    // If the page stalled, skip what is already too late rather than play a burst.
    const late = this.ctx.currentTime - (this.t0 + this.step * s16);
    if (late > 0.2) this.step += Math.ceil(late / s16);
    while (this.t0 + this.step * s16 < until) {
      this.play(this.step, this.t0 + this.step * s16);
      this.step++;
    }
  }

  private play(n: number, t: number) {
    const { ctx } = this;
    const { stems } = this.out;
    const s16 = this.sixteenth;
    const s = n % 16;
    const bar = (n >> 4) % 4;
    if (s === 0 && this.pending !== undefined) {
      this.current = this.pending;
      this.pending = undefined;
    }
    const key = this.current?.transpose ?? 0;
    const arp = this.current?.arp ?? DEFAULT_ARP;

    if (s % 4 === 0) {
      const o = ctx.createOscillator();
      const a = ctx.createGain();
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
      a.gain.setValueAtTime(0.95, t);
      a.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(a).connect(stems.kick);
      o.onended = () => a.disconnect();
      o.start(t);
      o.stop(t + 0.34);
      this.out.onKick(t);
    }
    if (s in BASS) {
      this.tone(stems.bass, 'sawtooth', ROOT[bar] + key + BASS[s], t, s16 * 2, 0.3, 900);
      this.tone(stems.bass, 'square', ROOT[bar] + key + 12 + BASS[s], t, s16 * 1.6, 0.1, 700);
    }
    this.hiss(stems.hat, t, s % 4 === 2 ? 0.16 : 0.04, s % 4 === 2 ? 0.16 : 0.06, 7500);
    if (s === 4 || s === 12) this.hiss(stems.clap, t, 0.2, 0.34, 1400);
    if (s === 0) CHORDS[bar].forEach((m, i) => this.tone(stems.pad, 'sawtooth', m + key, t, s16 * 15.5, 0.055, 1900, i % 2 ? 7 : -7));
    if (s === 6 || s === 11) CHORDS[bar].forEach((m) => this.tone(stems.pad, 'square', m + key + 12, t, s16 * 1.2, 0.035, 2600));
    this.tone(stems.arp, 'square', CHORDS[bar][arp[n % arp.length]] + key + 12 * (1 + (s >> 3)), t, s16 * 0.8, 0.055, 3200);
    const lead = LEAD[n % 64];
    if (lead) {
      this.tone(stems.lead, 'sawtooth', lead + key, t, s16 * 2.8, 0.09, 4200, 6);
      this.tone(stems.lead, 'sawtooth', lead + key, t, s16 * 2.8, 0.09, 4200, -6);
    }
  }

  private tone(out: AudioNode, type: OscillatorType, midi: number, t: number, len: number, gain: number, cut: number, detune = 0) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    const a = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = type;
    o.frequency.value = hz(midi);
    o.detune.value = detune;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), t + len);
    f.Q.value = 4;
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(gain, t + 0.008);
    a.gain.setValueAtTime(gain, t + len * 0.6);
    a.gain.linearRampToValueAtTime(0, t + len);
    o.connect(f).connect(a).connect(out);
    o.onended = () => a.disconnect();
    o.start(t);
    o.stop(t + len + 0.02);
  }

  private hiss(out: AudioNode, t: number, len: number, gain: number, highpass: number) {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    const a = ctx.createGain();
    const f = ctx.createBiquadFilter();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = highpass;
    a.gain.setValueAtTime(gain, t);
    a.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(a).connect(out);
    s.onended = () => a.disconnect();
    s.start(t);
    s.stop(t + len);
  }
}
