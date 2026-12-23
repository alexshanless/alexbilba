import type { StemMix } from '../content/types';
import { AudioEngine } from './engine';
import { AudioPulseDriver } from './pulseDriver';
import { preferPlayback } from './session';
import { SynthSource } from './synthSource';

// Glue between the sound and a page: unlocking, the mute and volume controls,
// pause on hide, and the audio clock for the visuals. Used by /lab/hallway and,
// with a "Sound on" button, by /lab/drive.

const STORE = 'lab-sound-v1';

export interface Party {
  readonly driver: AudioPulseDriver;
  readonly engine: AudioEngine | null;
  /** Why sound is off, if it failed. */
  readonly error: string | null;
  /** The playback session type the browser accepted, null where unsupported. */
  readonly session: string | null;
  /** Create and start the audio. Call inside a click or tap, or browsers keep it silent. */
  unlock(): AudioEngine | null;
  /** Mute toggle (doubles as "Sound on" before unlock) and volume range. */
  controls(firstMix: () => StemMix): HTMLElement[];
  onVisibility(visible: boolean): void;
  status(): string;
}

export function createParty(): Party {
  let engine: AudioEngine | null = null;
  let error: string | null = null;
  let session: string | null = null;
  const driver = new AudioPulseDriver(() => engine);
  let saved = { volume: 0.7, muted: false };
  try {
    saved = { ...saved, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
  } catch {
    // Storage blocked: defaults.
  }
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ volume: engine?.volumeLevel ?? saved.volume, muted: engine?.isMuted ?? saved.muted }));
    } catch {
      // Storage blocked.
    }
  };
  let refresh = () => {};

  function unlock() {
    if (engine || error) return engine;
    try {
      session = preferPlayback();
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) throw new Error('Web Audio unsupported');
      const ctx = new Ctx({ latencyHint: 'interactive' });
      engine = new AudioEngine(ctx, new SynthSource());
      engine.setVolume(saved.volume);
      engine.setMuted(saved.muted);
      engine.start();
      ctx.resume().catch((e: unknown) => {
        error = String(e);
      });
      // If the browser drops the context (iOS interruption), the fake clock takes over.
      ctx.addEventListener('statechange', () => refresh());
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      engine = null;
    }
    refresh();
    return engine;
  }

  // Some browsers will not resume without a gesture after an interruption.
  addEventListener('pointerdown', () => {
    if (engine && !document.hidden && engine.ctx.state !== 'running' && engine.ctx.state !== 'closed') void engine.resume();
  }, { capture: true });

  function controls(firstMix: () => StemMix) {
    const mute = Object.assign(document.createElement('button'), { type: 'button', className: 'sound' });
    const volume = Object.assign(document.createElement('input'), {
      type: 'range', min: '0', max: '1', step: '0.05', className: 'volume', value: String(saved.volume),
    });
    volume.setAttribute('aria-label', 'Volume');

    refresh = () => {
      if (!engine) {
        mute.textContent = error ? 'No sound' : 'Sound on';
        mute.setAttribute('aria-pressed', 'false');
        mute.disabled = !!error;
        return;
      }
      mute.disabled = false;
      mute.textContent = engine.isMuted ? 'Unmute' : 'Mute';
      mute.setAttribute('aria-pressed', String(engine.isMuted));
    };
    mute.addEventListener('click', () => {
      if (!engine) {
        const e = unlock();
        // Opened straight on the drive: land the current stop's mix on the next beat.
        e?.drop(0.3, firstMix());
        return;
      }
      engine.setMuted(!engine.isMuted);
      save();
      refresh();
    });
    volume.addEventListener('input', () => {
      saved.volume = Number(volume.value);
      engine?.setVolume(saved.volume);
      if (engine?.isMuted && saved.volume > 0) engine.setMuted(false);
      save();
      refresh();
    });
    refresh();
    return [mute, volume];
  }

  function onVisibility(visible: boolean) {
    if (!engine) return;
    // Suspending freezes the audio clock with the scheduler, so the beat picks up where it stopped.
    if (visible) void engine.resume();
    else void engine.suspend();
  }

  function status() {
    if (error) return `audio failed: ${error}`;
    if (!engine) return 'audio locked (fake clock)';
    const ctx = engine.ctx as AudioContext;
    const ms = (s: number | undefined) => (s === undefined ? '?' : (s * 1000).toFixed(0));
    return `audio ${ctx.state} · ${driver.live ? 'audio clock' : 'fake clock'} · out ${ms(ctx.outputLatency)}ms base ${ms(ctx.baseLatency)}ms · session ${session ?? 'n/a'}`;
  }

  return {
    driver,
    get engine() {
      return engine;
    },
    get error() {
      return error;
    },
    get session() {
      return session;
    },
    unlock,
    controls,
    onVisibility,
    status,
  };
}
