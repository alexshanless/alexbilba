import type { StemMix } from '../content/types';

// INTERFACE. Jobs may read this file but not change it.
//
// The jog wheel and drum pads (SPEC 6). AudioEngine (src/audio/engine.ts)
// implements ToyAudioHost.

export interface ToyAudioHost {
  readonly ctx: BaseAudioContext;
  /** Connect pad and scratch audio here. It reaches the compressor, analyser and volume, never the wall filter. */
  readonly fxBus: AudioNode;
  /** Audio time of beat 0 of the track. */
  readonly t0: number;
  /** Seconds per beat. */
  readonly beatLength: number;
  /** Bars in one loop of the track (4 beats a bar). */
  readonly barsPerLoop: number;
  /** Silence the live track while scratching (true) and bring it back (false). Ramps over 8 ms. */
  setMainDuck(on: boolean): void;
  /** One full loop rendered with this mix and the current disc and faders, raw: sample 0 is beat 0 of the loop. */
  renderLoop(mix: StemMix): Promise<AudioBuffer>;
  /** The stem levels playing now. */
  currentMix(): StemMix;
}

export const PAD_NAMES = ['kick', 'snare', 'clap', 'hat', 'tom', 'zap', 'horn', 'cowbell'] as const;
export type PadName = (typeof PAD_NAMES)[number];
/** Keyboard keys for the pads, in PAD_NAMES order. Active only while the pad panel is open. */
export const PAD_KEYS = ['q', 'w', 'e', 'r', 'a', 's', 'd', 'f'] as const;

export interface ScratchDeck {
  /** Finger down on the platter: the deck takes over from the live track at the current beat. */
  grab(): void;
  /**
   * Platter speed in beats per second while grabbed. 0 holds still and is
   * silent; negative plays backwards. Direction changes must not click.
   */
  setVelocity(beatsPerSecond: number): void;
  /** Finger up: the live track comes back exactly on the beat, as if never scratched. */
  release(): void;
  /** A short scripted scratch, for the arrow keys. */
  nudge(direction: 1 | -1): void;
  /**
   * Record the loop again from what plays now (call after a stop, disc or
   * fader change). Never while scratching: a call during a scratch waits for
   * release, and a new copy is only swapped in between scratches.
   */
  rerecord(): void;
  /** Beats the deck is ahead (+) or behind (-) the live track. 0 when idle. Visuals add this to pulse.scratch. */
  readonly offsetBeats: number;
  readonly active: boolean;
  dispose(): void;
}

export interface PadKit {
  /** Play pad `index` (PAD_NAMES order) now, or at audio time `when`. */
  hit(index: number, when?: number): void;
  /** Called on every hit, with 0 to 1 strength. Returns an unsubscribe function. */
  onHit(listener: (index: number, strength: number) => void): () => void;
  dispose(): void;
}

export interface JogWheel {
  readonly element: HTMLElement;
  destroy(): void;
}

export interface PadPanel {
  readonly element: HTMLElement;
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  destroy(): void;
}

export type CreateScratchDeck = (host: ToyAudioHost) => Promise<ScratchDeck>;
export type CreatePadKit = (host: ToyAudioHost) => PadKit;
/** The deck may not exist yet (sound not started): `deck` returns null until it does. */
export type MountJogWheel = (slot: HTMLElement, deck: () => ScratchDeck | null) => JogWheel;
export type MountPadPanel = (slot: HTMLElement, kit: () => PadKit | null) => PadPanel;
