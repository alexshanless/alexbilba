import type { StemMix } from '../content/types';
import type { CreateScratchDeck, ToyAudioHost } from './types';

const FADE = 0.008;
const wrap = (value: number, period: number) => ((value % period) + period) % period;

async function render(host: ToyAudioHost, mix: StemMix) {
  const forward = await host.renderLoop(mix);
  const reverse = host.ctx.createBuffer(forward.numberOfChannels, forward.length, forward.sampleRate);
  for (let c = 0; c < forward.numberOfChannels; c++) {
    reverse.getChannelData(c).set(forward.getChannelData(c));
    reverse.getChannelData(c).reverse();
  }
  return { forward, reverse };
}

export const createScratchDeck: CreateScratchDeck = async (host) => {
  const { ctx, beatLength } = host;
  type Copy = Awaited<ReturnType<typeof render>>;
  let buffers: Copy | null = await render(host, host.currentMix());
  /** A new copy that finished during a scratch: swapped in on release. */
  let waiting: Copy | null = null;
  let wanted = false;
  let renders = 0;
  let disposed = false;
  let active = false;
  let position = 0;
  let velocity = 0;
  let anchor = 0;
  let releasedOffset = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const voices = new Set<ReturnType<typeof startVoice>>();
  let voice: ReturnType<typeof startVoice> | undefined;

  /** Record again from what plays now. Never starts during a scratch; the newest request wins. */
  function rerecord() {
    if (disposed) return;
    if (active) {
      wanted = true;
      return;
    }
    wanted = false;
    const id = ++renders;
    void render(host, host.currentMix()).then(next => {
      if (disposed || id !== renders) return;
      if (active) waiting = next;
      else buffers = next;
    }).catch(() => {
      // Keep the playable copy.
    });
  }

  const live = (t: number) => (t - host.t0) / beatLength;
  const cursor = (t: number) => position + (t - anchor) * velocity;

  function startVoice(t: number, speed: number, buffer: AudioBuffer) {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const seconds = wrap(position, host.barsPerLoop * 4) * beatLength;
    // Reverse sample zero is the last sample of the forward buffer.
    const offset = speed > 0 ? seconds : buffer.duration - 1 / buffer.sampleRate - seconds;
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = Math.abs(speed) * beatLength;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + FADE);
    source.connect(gain).connect(host.fxBus);
    const playing = { source, gain, start: t };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      voices.delete(playing);
    };
    voices.add(playing);
    source.start(t, wrap(offset, buffer.duration));
    return playing;
  }

  function fade(t: number) {
    if (!voice) return;
    const { gain, source, start } = voice;
    // Preserve the instantaneous level even when reversing mid-attack.
    gain.gain.cancelScheduledValues(t);
    gain.gain.linearRampToValueAtTime(Math.min(1, (t - start) / FADE), t);
    gain.gain.linearRampToValueAtTime(0, t + FADE);
    source.stop(t + FADE);
    voice = undefined;
  }

  function grab() {
    if (disposed) return;
    clearTimeout(timer);
    if (active) release();
    anchor = ctx.currentTime;
    position = live(anchor);
    velocity = 0;
    active = true;
    host.setMainDuck(true);
  }

  function setVelocity(speed: number) {
    if (!active || !Number.isFinite(speed) || speed === velocity) return;
    const t = ctx.currentTime;
    position = cursor(t);
    anchor = t;
    if (voice && Math.sign(speed) === Math.sign(velocity)) {
      voice.source.playbackRate.setValueAtTime(Math.abs(speed) * beatLength, t);
    } else {
      fade(t);
      if (speed && buffers) voice = startVoice(t, speed, speed > 0 ? buffers.forward : buffers.reverse);
    }
    velocity = speed;
  }

  function release() {
    clearTimeout(timer);
    if (!active) return;
    const t = ctx.currentTime;
    releasedOffset = cursor(t) - live(t);
    anchor = t;
    fade(t);
    active = false;
    host.setMainDuck(false);
    if (waiting) {
      buffers = waiting;
      waiting = null;
    }
    if (wanted) rerecord();
  }

  return {
    grab, release, setVelocity, rerecord,
    get active() { return active; },
    get offsetBeats() {
      const t = ctx.currentTime;
      if (active) return cursor(t) - live(t);
      const remaining = 1 - (t - anchor) / 0.18;
      return remaining > 0 ? releasedOffset * remaining ** 2 : 0;
    },
    nudge(direction) {
      if (disposed) return;
      grab();
      const leg = beatLength / 8;
      setVelocity(direction * 0.25 / leg);
      timer = setTimeout(() => {
        setVelocity(-direction * 0.25 / leg);
        timer = setTimeout(release, leg * 1000);
      }, leg * 1000);
    },
    dispose() {
      release();
      disposed = true;
      buffers = null;
      waiting = null;
      releasedOffset = 0;
      if (ctx.state !== 'running') {
        for (const { source, gain } of voices) {
          source.stop();
          source.disconnect();
          gain.disconnect();
        }
        voices.clear();
      }
    },
  };
};
