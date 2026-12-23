import { PAD_NAMES, type CreatePadKit } from './types';

export const createPadKit: CreatePadKit = ({ ctx, fxBus }) => {
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.25), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const listeners = new Set<(index: number, strength: number) => void>();
  const voices = new Map<AudioScheduledSourceNode, () => void>();
  let disposed = false;

  function play(source: AudioScheduledSourceNode, at: number, duration: number, level: number, filter?: BiquadFilterNode) {
    const amp = ctx.createGain();
    const end = at + duration;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, end - 0.003);
    amp.gain.linearRampToValueAtTime(0, end);
    if (filter) source.connect(filter).connect(amp);
    else source.connect(amp);
    amp.connect(fxBus);
    const clean = () => {
      source.disconnect();
      filter?.disconnect();
      amp.disconnect();
      voices.delete(source);
    };
    voices.set(source, clean);
    source.onended = clean;
    source.start(at);
    source.stop(end);
  }

  function tone(at: number, type: OscillatorType, hz: number, to: number, duration: number, level: number) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration * 0.65);
    play(osc, at, duration, level);
  }

  function hiss(at: number, type: BiquadFilterType, hz: number, duration: number, level: number) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    play(source, at, duration, level, filter);
  }

  return {
    hit(index, when = ctx.currentTime) {
      if (disposed || !PAD_NAMES[index] || !Number.isFinite(when)) return;
      const at = Math.max(when, ctx.currentTime);
      switch (PAD_NAMES[index]) {
        case 'kick':
          tone(at, 'sine', 144, 44, 0.24, 0.42);
          break;
        case 'snare':
          tone(at, 'triangle', 210, 124, 0.12, 0.16);
          hiss(at, 'highpass', 1300, 0.16, 0.28);
          break;
        case 'clap':
          for (const delay of [0, 0.014, 0.029]) {
            hiss(at + delay, 'bandpass', 1450, delay < 0.029 ? 0.014 : 0.16, 0.38);
          }
          break;
        case 'hat':
          hiss(at, 'highpass', 6900, 0.08, 0.23);
          break;
        case 'tom':
          tone(at, 'sine', 220, 84, 0.29, 0.35);
          break;
        case 'zap':
          tone(at, 'sawtooth', 1600, 76, 0.19, 0.17);
          break;
        case 'horn':
          tone(at, 'sawtooth', 222, 247, 0.32, 0.16);
          tone(at, 'sawtooth', 330, 370, 0.32, 0.11);
          break;
        case 'cowbell':
          tone(at, 'square', 540, 540, 0.13, 0.11);
          tone(at, 'square', 800, 800, 0.09, 0.08);
          break;
      }
      for (const listener of listeners) listener(index, 1);
    },
    onHit(listener) {
      if (!disposed) listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      disposed = true;
      listeners.clear();
      for (const [source, clean] of voices) {
        source.stop();
        clean();
      }
    },
  };
};
