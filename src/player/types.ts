import type { StemMix } from '../content/types';
import type { Pulse } from '../pulse/pulse';
import type { SkinId, SkinTokens } from '../skins/types';

// The player (party mode): a glass console floating at the bottom. Plain DOM, no
// framework. The page owns the state; the player shows it and reports input.
// Layout contract with the page (src/party/mount.ts): text and scene stay above
// `element`'s top. Opening the Deck or the section list never moves that top.

/** What the play button does. 'locked': sound not started yet. */
export type SoundState = 'locked' | 'on' | 'paused' | 'failed';

export interface PlayerDisc {
  name: string;
  /** The record sleeve's colors, for the play button's label. */
  sleeve: string;
  ink: string;
}

export interface PlayerOptions {
  /** Section names, in order. */
  sections: string[];
  /** Each section's stem mix: its waveform is drawn from the music it plays. */
  mixes: StemMix[];
  pulse: Pulse;
  skins: readonly SkinTokens[];
  skin: SkinId;
  /** 0 to 1. */
  volume: number;
  sound: SoundState;
  onStop(index: number): void;
  onVolume(volume: number): void;
  /** Play or pause: start sound, mute or unmute. The page decides. */
  onSoundButton(): void;
  onSkin(id: SkinId): void;
  onEject(): void;
  /** What the open Deck must stay off: the text on screen and the LED wall's corners (CSS px). */
  avoid?(): { text: DOMRect | null; wall: number[] | null };
}

export interface Player {
  readonly element: HTMLElement;
  /** Empty containers for the toys, inside the Deck; `disc` is where a picked disc flies to. */
  readonly slots: { jog: HTMLElement; pads: HTMLElement; disc: HTMLElement };
  /** The pad panel's open/close, so its key shortcuts work only while the Deck is open. */
  attachPads(pads: { open(): void; close(): void }): void;
  /** The current stop. */
  setStop(index: number): void;
  /** The scroll position along the stops, 0 to sections - 1: moves the playhead. */
  setRoad(road: number): void;
  setDisc(disc: PlayerDisc | null): void;
  setVolume(volume: number): void;
  setSound(state: SoundState): void;
  setSkin(id: SkinId): void;
  /** The room's color: the skin's accent, or the loaded record's. Never used for text. */
  setAccent(color: string): void;
  /** Once per animation frame. */
  frame(): void;
  destroy(): void;
}
