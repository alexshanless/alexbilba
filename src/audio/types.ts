import type { Stem, TrackVariant } from '../content/types';

/** Where a track sends its sound. The engine owns everything after these buses. */
export interface StemOutputs {
  stems: Record<Stem, AudioNode>;
  /** Called with the audio time of every kick, so the engine can duck the pads. */
  onKick(time: number): void;
}

/**
 * The only thing the engine knows about the music. The synth placeholder
 * implements it now; a stem-file version (one looped AudioBuffer per stem,
 * all started at the same time) can replace it without touching the UI or 3D.
 */
export interface TrackSource {
  readonly bpm: number;
  readonly barsPerLoop: number;
  /** Create per-context resources and remember where to play. Works on an OfflineAudioContext too. */
  attach(ctx: BaseAudioContext, out: StemOutputs): void;
  /** Bar 1, beat 1 of the loop sounds at this audio time. */
  start(when: number): void;
  /** Schedule everything that starts before `until`. A stem-file source only reports kicks here. */
  pump(until: number): void;
  stop(): void;
  /**
   * Change key and arp (a loaded disc), or go back to the default (null).
   * Takes effect on the next bar line, so the change lands on the beat.
   */
  setVariant(variant: TrackVariant | null): void;
  /** The variant playing or about to play, so a rendered copy can match it. */
  readonly variant: TrackVariant | null;
}
