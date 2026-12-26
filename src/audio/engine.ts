import { STEMS, type Stem, type StemMix, type TrackVariant } from '../content/types';
import { BAND_COUNT, WAVE_SIZE, setClock, type Pulse } from '../pulse/pulse';
import type { ToyAudioHost } from '../toys/types';
import type { TrackSource } from './types';

// The mix graph and every number in it come from reference/prototype.html:
//
//   stems ─ trim (faders) ─┬─ kick, hat, clap, lead ─────────────┐
//                          └─ bass, pad, arp ─ duck (kick pump) ─┴─ wall (lowpass) ─ room ─ compressor ─┬─ analyser
//                                                                                          └─ volume ─ limiter ─ out
//
// The limiter is the one addition: at full volume the prototype's chain peaks
// about 3 dB over full scale on kick transients and clips.
// "wall" is the hallway wall: a lowpass that muffles the party until the drop.
// "room" is how loud the party is from where you stand.

/** Stem levels heard through the wall. Prototype HALLMIX. */
export const HALL_MIX: StemMix = { kick: 1, bass: 1, hat: 0, clap: 0, pad: 0.8, arp: 0, lead: 0 };

const DUCKED = new Set<Stem>(['bass', 'pad', 'arp']);
const DRUMS: Stem[] = ['kick', 'hat', 'clap'];
/** Time constant for mix changes: about 0.27 s to settle (prototype). */
const MIX_TAU = 0.09;
const OPEN_HZ = 19000;
/** Filter at full road depth, halfway between stops: closed "slightly". */
const ROAD_CLOSED_HZ = 2600;
const LOOKAHEAD = 0.13;
/** Room gain added at the party door, over the 0.09 floor. Prototype: 0.42. */
const HALL_DOOR = 0.24;
/** Room gain in the half beat before the drop lands: about -35 dB, almost silent. */
const DROP_FLOOR = 0.02;
/** Room gain once inside (prototype). */
const ROOM_GAIN = 1.15;
/** Low-pass while heard through the club's walls from outside. */
const CLUB_WALL_HZ = 700;

export class AudioEngine implements ToyAudioHost {
  readonly ctx: BaseAudioContext;
  readonly source: TrackSource;
  readonly analyser: AnalyserNode;
  /** Final node before the destination; measurement taps hang off it. */
  readonly output: GainNode;
  /**
   * Input for sounds outside the track: drum pads and the scratch deck. It
   * joins after the wall filter and the main gate, before the compressor, so
   * these sounds are never muffled and still reach the analyser and volume.
   */
  readonly fxBus: GainNode;
  place: 'hall' | 'room' = 'hall';
  t0 = 0;
  /** Audio time of the last drop's landing, for measurement. */
  lastHit = 0;

  private readonly buses = {} as Record<Stem, GainNode>;
  /** The Stack faders: a level per stem on top of the section mix. */
  private readonly trims = {} as Record<Stem, GainNode>;
  private readonly trimLevels = Object.fromEntries(STEMS.map((stem) => [stem, 1])) as Record<Stem, number>;
  private readonly duck: GainNode;
  private readonly wall: BiquadFilterNode;
  private readonly room: GainNode;
  private readonly volumeNode: GainNode;
  /** Mutes the live track while the scratch deck plays its rendered copy. */
  private readonly mainGate: GainNode;
  private readonly freq: Uint8Array<ArrayBuffer>;
  private readonly wave: Float32Array<ArrayBuffer>;
  private readonly targets: StemMix = { ...HALL_MIX };
  private filterTarget = 300;
  private roomTarget = 0.12;
  private volume = 0.7;
  private muted = false;
  /** Paused by the listener: the context is suspended and stays so until play(). */
  private pausedFlag = false;
  /** While the sound comes back: audio time of the beat it lands on. Null otherwise. */
  resumeAt: number | null = null;
  private landing = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private quietUntil = 0;
  /** After hush(): the hallway no longer moves the sound. */
  private hushed = false;
  /** The party door is about to open (touch): the hallway level stays where swell() put it. */
  private swelling = false;
  private started = false;

  /**
   * options.raw: send the track straight out after the room gain, with no
   * compressor, volume or limiter. Used to render the loop for the scratch
   * deck, which then goes through this engine's own chain.
   */
  constructor(ctx: BaseAudioContext, source: TrackSource, options: { raw?: boolean } = {}) {
    this.ctx = ctx;
    this.source = source;

    this.wall = ctx.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = 300;
    this.wall.Q.value = 2.5;
    this.room = ctx.createGain();
    this.room.gain.value = 0.12;
    this.volumeNode = ctx.createGain();
    this.volumeNode.gain.value = this.volume * this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.72;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.wave = new Float32Array(this.analyser.fftSize);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    this.output = ctx.createGain();
    // Undo the limiter's built-in makeup gain and leave headroom under full scale.
    this.output.gain.value = 0.8;

    this.mainGate = ctx.createGain();
    this.fxBus = ctx.createGain();
    this.wall.connect(this.room).connect(this.mainGate);
    if (options.raw) {
      this.mainGate.connect(ctx.destination);
    } else {
      this.mainGate.connect(comp);
      this.fxBus.connect(comp);
      comp.connect(this.analyser);
      comp.connect(this.volumeNode).connect(limiter).connect(this.output).connect(ctx.destination);
    }

    this.duck = ctx.createGain();
    this.duck.connect(this.wall);
    for (const stem of STEMS) {
      const bus = ctx.createGain();
      bus.gain.value = HALL_MIX[stem];
      const trim = ctx.createGain();
      bus.connect(trim).connect(DUCKED.has(stem) ? this.duck : this.wall);
      this.buses[stem] = bus;
      this.trims[stem] = trim;
    }

    source.attach(ctx, {
      stems: this.buses,
      onKick: (t) => {
        // Pump the pads on each kick, while the kick is in the mix (prototype).
        if (this.place !== 'hall' && this.targets.kick <= 0.01) return;
        const g = this.duck.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(0.35, t);
        g.linearRampToValueAtTime(1, t + 0.26);
      },
    });
  }

  get barsPerLoop() {
    return this.source.barsPerLoop;
  }

  /** The stem levels the track is heading to now. */
  currentMix(): StemMix {
    return { ...this.targets };
  }

  /** A loaded disc's key and arp, or null for the default. Lands on the next bar line. */
  setVariant(variant: TrackVariant | null) {
    this.source.setVariant(variant);
  }

  /**
   * A Stack fader: the level of these stems on top of the section mix, 0 to 1.
   * Squared, so the fader's travel sounds even. Follows the hand within ~30 ms.
   */
  setTrim(stems: readonly Stem[], level: number) {
    const v = Math.min(1, Math.max(0, level));
    for (const stem of stems) {
      this.trimLevels[stem] = v;
      this.trims[stem].gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.01);
    }
  }

  /** Silence the live track (on) or bring it back (off), over 8 ms so it never clicks. */
  setMainDuck(on: boolean) {
    const g = this.mainGate.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? 0 : 1, t + 0.008);
  }

  /**
   * Render one full loop of the track, as heard in the room with this mix,
   * the loaded disc and the fader levels: sample 0 is beat 0 of the loop. Raw (before compressor and volume), so it
   * plays through this engine's chain via fxBus like the live track does.
   */
  async renderLoop(mix: StemMix): Promise<AudioBuffer> {
    const LEAD = 0.08;
    const beats = this.source.barsPerLoop * 4;
    const seconds = beats * this.beatLength;
    const rate = this.ctx.sampleRate;
    const offline = new OfflineAudioContext(1, Math.ceil((seconds + LEAD) * rate), rate);
    const SourceType = this.source.constructor as new () => TrackSource;
    const source = new SourceType();
    // The copy plays what is about to be heard: the same disc and faders.
    source.setVariant(this.source.variant);
    const engine = new AudioEngine(offline, source, { raw: true });
    for (const stem of STEMS) engine.setTrim([stem], this.trimLevels[stem]);
    engine.place = 'room';
    engine.wall.frequency.value = OPEN_HZ;
    engine.wall.Q.value = 0.5;
    engine.room.gain.value = ROOM_GAIN;
    for (const stem of STEMS) engine.buses[stem].gain.value = mix[stem];
    engine.start();
    engine.pump(seconds + LEAD);
    const rendered = await offline.startRendering();
    const out = new AudioBuffer({ length: Math.round(seconds * rate), sampleRate: rate, numberOfChannels: 1 });
    out.copyToChannel(rendered.getChannelData(0).subarray(Math.round(engine.t0 * rate), Math.round(engine.t0 * rate) + out.length), 0);
    return out;
  }

  /**
   * One loop of a fresh source with this mix, rendered offline (no user gesture needed), raw.
   * For pictures of the music, such as the player's waveform; low sample rates are fine.
   */
  static async renderSection(source: TrackSource, mix: StemMix, rate = 16000): Promise<Float32Array> {
    const LEAD = 0.08;
    const seconds = source.barsPerLoop * 4 * (60 / source.bpm);
    const offline = new OfflineAudioContext(1, Math.ceil((seconds + LEAD) * rate), rate);
    const engine = new AudioEngine(offline, source, { raw: true });
    engine.place = 'room';
    engine.wall.frequency.value = Math.min(OPEN_HZ, rate / 2 - 1);
    engine.wall.Q.value = 0.5;
    engine.room.gain.value = ROOM_GAIN;
    for (const stem of STEMS) engine.buses[stem].gain.value = mix[stem];
    engine.start();
    engine.pump(seconds + LEAD);
    const rendered = await offline.startRendering();
    const from = Math.round(engine.t0 * rate);
    return rendered.getChannelData(0).slice(from, from + Math.round(seconds * rate));
  }

  get beatLength() {
    return 60 / this.source.bpm;
  }

  get running() {
    return this.started && this.ctx.state === 'running';
  }

  /** Start the loop. On a live context this also starts the 25 ms scheduler. */
  start() {
    if (this.started) return;
    this.started = true;
    this.t0 = this.ctx.currentTime + 0.08;
    this.source.start(this.t0);
    if (this.ctx instanceof AudioContext) {
      this.pump();
      this.timer = setInterval(() => this.pump(), 25);
    }
  }

  pump(until = this.ctx.currentTime + LOOKAHEAD) {
    if (this.ctx instanceof AudioContext && this.ctx.state !== 'running') return;
    this.source.pump(until);
  }

  // ---- hallway ----

  /**
   * 0 far from the party door, 1 at it: louder and a little clearer (prototype torch()).
   * The prototype rises to 0.51 at the door; measured, that is 6.7 LU under the
   * drop, about two thirds as loud. HALL_DOOR keeps the hallway at half (-10 LU).
   */
  setHallway(near: number) {
    if (this.place !== 'hall' || this.hushed || this.swelling) return;
    const t = this.ctx.currentTime;
    this.room.gain.setTargetAtTime(0.09 + near * near * HALL_DOOR, t, 0.08);
    this.wall.frequency.setTargetAtTime(230 + near * 230, t, 0.08);
  }

  /**
   * The party door on touch: the bass behind it swells over `seconds`, the
   * wall opening a little, before drop() opens it for real.
   */
  swell(seconds = 0.5) {
    if (this.place !== 'hall' || this.hushed) return;
    this.swelling = true;
    const t = this.ctx.currentTime;
    const f = this.wall.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(f.value, 200), t);
    f.exponentialRampToValueAtTime(620, t + seconds);
    const g = this.room.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.09 + HALL_DOOR * 1.15, t + seconds);
  }

  /**
   * Open the wall so the full mix lands on a beat at least `wait` seconds away.
   * Returns the landing time. Based on the prototype's drop(), made to hit:
   * the riser runs until half a beat before the landing, the music then drops
   * almost to silence, and on the beat every stem comes in at its full level
   * at once. Stems and filter change while the music is silent, so nothing
   * clicks; the room comes back up over 4 ms with the kick.
   */
  drop(wait: number, mix: StemMix) {
    const t = this.ctx.currentTime;
    const beat = this.beatLength;
    const hit = this.t0 + Math.ceil((t + wait - this.t0) / beat) * beat;
    const cut = Math.max(t + 0.03, hit - beat / 2);
    const silent = Math.min(hit - 0.01, cut + 0.03);
    const swap = hit - 0.006;
    this.place = 'room';

    const f = this.wall.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(f.value, 200), t);
    f.exponentialRampToValueAtTime(1500, silent);
    f.setValueAtTime(OPEN_HZ, swap);
    const q = this.wall.Q;
    q.cancelScheduledValues(t);
    q.setValueAtTime(q.value, t);
    q.setValueAtTime(0.5, swap);

    const g = this.room.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.28, cut);
    g.linearRampToValueAtTime(DROP_FLOOR, silent);
    g.setValueAtTime(DROP_FLOOR, hit);
    g.linearRampToValueAtTime(ROOM_GAIN, hit + 0.004);
    this.roomTarget = ROOM_GAIN;

    for (const stem of STEMS) {
      const p = this.buses[stem].gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.setValueAtTime(mix[stem], swap);
      this.targets[stem] = mix[stem];
    }
    this.filterTarget = OPEN_HZ;
    // Leave the drop's automation alone until it has landed.
    this.quietUntil = hit + 0.3;
    this.lastHit = hit;
    return hit;
  }

  /**
   * Fade the party out (the simple door): the wall closes, so it sounds further
   * away, and the room fades to silence over about `seconds`.
   */
  hush(seconds = 0.6) {
    const t = this.ctx.currentTime;
    this.place = 'hall';
    this.hushed = true;
    this.quietUntil = t + seconds + 1;
    const f = this.wall.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(60, f.value), t);
    f.exponentialRampToValueAtTime(90, t + seconds * 0.8);
    this.room.gain.cancelScheduledValues(t);
    this.room.gain.setValueAtTime(this.room.gain.value, t);
    this.room.gain.setTargetAtTime(0, t, seconds / 4);
  }

  /** The light switch: a short dry snap, after the volume control so mute silences it. */
  click() {
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    const length = Math.round(ctx.sampleRate * 0.03);
    const buffer = new AudioBuffer({ length, sampleRate: ctx.sampleRate, numberOfChannels: 1 });
    const data = buffer.getChannelData(0);
    let seed = 3;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const k = i / ctx.sampleRate;
      // A bright tick, then the body of the switch.
      data[i] = (noise * Math.exp(-k / 0.0018) * 0.9 + Math.sin(2 * Math.PI * 1900 * k) * Math.exp(-k / 0.006) * 0.35);
    }
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: 0.5 });
    source.connect(gain).connect(this.volumeNode);
    source.start(t);
  }

  // ---- mix ----

  setMix(mix: StemMix, at = this.ctx.currentTime) {
    for (const stem of STEMS) {
      this.buses[stem].gain.setTargetAtTime(mix[stem], at, MIX_TAU);
      this.targets[stem] = mix[stem];
    }
  }

  /**
   * Tie the sound to road position. At a stop: that stop's mix. On the road:
   * crossfade toward the next stop's mix while the drums thin out and the
   * filter closes a little, most at the middle of the road, so the full mix
   * of the next stop lands on arrival. Symmetric, so it works in reverse.
   * depth 0 turns the thinning and filter off and keeps the crossfade.
   * muffle (0 to 1) is how much the music is heard through the club's walls:
   * low-passed and quieter, opening as the camera passes the doorway.
   */
  setRoad(road: number, depth: number, mixes: StemMix[], muffle = 0) {
    if (this.place !== 'room' || this.ctx.currentTime < this.quietUntil) return;
    const last = mixes.length - 1;
    const r = Math.min(last, Math.max(0, road));
    const i = Math.min(last, Math.floor(r));
    const f = i >= last ? 0 : r - i;
    const from = mixes[i];
    const to = mixes[Math.min(last, i + 1)];
    const w = f * f * (3 - 2 * f);
    const dip = Math.max(0, Math.min(1, depth)) * Math.sin(Math.PI * f);
    const m = Math.max(0, Math.min(1, muffle));
    const t = this.ctx.currentTime;

    for (const stem of STEMS) {
      let g = from[stem] + (to[stem] - from[stem]) * w;
      if (DRUMS.includes(stem)) g *= 1 - 0.75 * dip;
      if (Math.abs(g - this.targets[stem]) > 0.004) {
        this.buses[stem].gain.setTargetAtTime(g, t, MIX_TAU * 0.6);
        this.targets[stem] = g;
      }
    }
    const logOpen = Math.log(OPEN_HZ);
    const roadHz = Math.exp(logOpen + (Math.log(ROAD_CLOSED_HZ) - logOpen) * dip);
    const wallHz = Math.exp(logOpen + (Math.log(CLUB_WALL_HZ) - logOpen) * m);
    const hz = Math.min(roadHz, wallHz);
    if (Math.abs(hz - this.filterTarget) / this.filterTarget > 0.01) {
      this.wall.frequency.setTargetAtTime(hz, t, MIX_TAU * 0.6);
      this.filterTarget = hz;
    }
    const room = ROOM_GAIN * (1 - 0.45 * m);
    if (Math.abs(room - this.roomTarget) > 0.005) {
      this.room.gain.setTargetAtTime(room, t, MIX_TAU);
      this.roomTarget = room;
    }
  }

  // ---- volume, mute, pause ----

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    this.applyVolume();
  }

  setMuted(on: boolean) {
    this.muted = on;
    this.applyVolume();
  }

  get volumeLevel() {
    return this.volume;
  }

  get isMuted() {
    return this.muted;
  }

  private applyVolume() {
    const g = this.volumeNode.gain;
    const t = this.ctx.currentTime;
    const level = this.muted ? 0 : this.volume * this.volume;
    // Coming back from a pause: hold silence until the landing beat, then in over 6 ms.
    if (this.resumeAt !== null && t < this.resumeAt) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(0, t);
      g.setValueAtTime(0, this.resumeAt);
      g.linearRampToValueAtTime(level, this.resumeAt + 0.006);
      return;
    }
    g.setTargetAtTime(level, t, 0.02);
  }

  get paused() {
    return this.pausedFlag;
  }

  /**
   * Pause: a quick fade, then the context stops, and the audio clock with it.
   * Hiding the page suspends too (suspend()); only play() undoes a pause.
   */
  async pause() {
    if (this.pausedFlag) return;
    this.pausedFlag = true;
    this.resumeAt = null;
    const g = this.volumeNode.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.06);
    await new Promise((r) => setTimeout(r, 80));
    // Pressed play again during the fade: stay running.
    if (this.pausedFlag) await this.suspend();
  }

  /**
   * Play after a pause: the music comes back in on a beat at least `lead` seconds away,
   * so the visuals can catch up to it. resumeAt says which.
   */
  async play(lead = 0.6) {
    if (!this.pausedFlag) return;
    this.pausedFlag = false;
    await this.resumeQuiet(lead);
  }

  /** Suspend without pausing (the page is hidden). */
  async suspend() {
    if (this.ctx instanceof AudioContext && this.ctx.state === 'running') await this.ctx.suspend();
  }

  /** Back from a hidden page or an interruption. Does nothing while paused. */
  async resume(lead = 0.6) {
    if (this.pausedFlag) return;
    await this.resumeQuiet(lead);
  }

  private async resumeQuiet(lead: number) {
    if (this.ctx instanceof AudioContext && this.ctx.state !== 'running') {
      // Silent from the first resumed sample; the gain opens on the landing beat.
      this.volumeNode.gain.cancelScheduledValues(this.ctx.currentTime);
      this.volumeNode.gain.setValueAtTime(0, this.ctx.currentTime);
      const beat = this.beatLength;
      const at = this.ctx.currentTime + lead;
      this.resumeAt = this.t0 + Math.ceil((at - this.t0) / beat) * beat;
      const landing = ++this.landing;
      await this.ctx.resume();
      if (landing !== this.landing || this.pausedFlag) return;
      this.applyVolume();
      const wait = (this.resumeAt - this.ctx.currentTime + 0.05) * 1000;
      setTimeout(() => {
        if (landing === this.landing) this.resumeAt = null;
      }, Math.max(0, wait));
    } else {
      this.applyVolume();
    }
  }

  // ---- what the visuals read ----

  /**
   * Audio time of the sound leaving the speakers at performance time `perfNowMs`.
   * Uses getOutputTimestamp where available, else subtracts reported latency.
   */
  audibleTime(perfNowMs: number) {
    const ctx = this.ctx as AudioContext;
    if (ctx.state === 'running' && typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      if (ts.contextTime && ts.performanceTime) return ts.contextTime + (perfNowMs - ts.performanceTime) / 1000;
    }
    return ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
  }

  /** Fill the shared beat state from the audio clock and the analyser. */
  sample(pulse: Pulse, perfNowMs: number) {
    pulse.bpm = this.source.bpm;
    setClock(pulse, Math.max(0, this.audibleTime(perfNowMs) - this.t0));
    pulse.running = this.running;

    this.analyser.getByteFrequencyData(this.freq);
    let sum = 0;
    for (let i = 0; i < BAND_COUNT; i++) {
      // The prototype's log-ish spacing: low bands get single bins, highs get many.
      const a = Math.floor(2 + (i / BAND_COUNT) ** 1.8 * 240);
      const b = Math.max(a + 1, Math.floor(2 + ((i + 1) / BAND_COUNT) ** 1.8 * 240));
      let peak = 0;
      for (let k = a; k < b; k++) peak = Math.max(peak, this.freq[k]);
      pulse.bands[i] = peak / 255;
      sum += pulse.bands[i];
    }
    pulse.level = sum / BAND_COUNT;

    this.analyser.getFloatTimeDomainData(this.wave);
    const step = this.wave.length / WAVE_SIZE;
    for (let i = 0; i < WAVE_SIZE; i++) pulse.wave[i] = this.wave[Math.floor(i * step)];
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.source.stop();
    if (this.ctx instanceof AudioContext) void this.ctx.close();
  }
}
