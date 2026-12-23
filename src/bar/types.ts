import type { Pulse } from '../pulse/pulse';
import type { SkinId, SkinTokens } from '../skins/types';

// INTERFACE. Jobs may read this file but not change it.
//
// The stereo bar (SPEC 6): fixed at the bottom in party mode. Plain DOM, no
// framework. The page owns the state; the bar shows it and reports input.

/** What the sound button shows. 'locked': sound not started yet ("Sound on"). */
export type SoundState = 'locked' | 'on' | 'muted' | 'failed';

export interface StereoBarOptions {
  /** Section names, in order. Presets 1 to N. */
  stops: string[];
  /** Shared beat state, read-only, for the mini spectrum. */
  pulse: Pulse;
  skins: readonly SkinTokens[];
  skin: SkinId;
  /** 0 to 1. */
  volume: number;
  sound: SoundState;
  onStop(index: number): void;
  onVolume(volume: number): void;
  /** The sound button was pressed: start sound, mute or unmute. The page decides. */
  onSoundButton(): void;
  onSkin(id: SkinId): void;
}

export interface StereoBar {
  readonly element: HTMLElement;
  /**
   * Empty, labeled containers the bar lays out for the toys. The jog wheel
   * and pad panel mount into these; the bar never fills them itself.
   */
  readonly slots: { jog: HTMLElement; pads: HTMLElement };
  /** The current stop: highlights its preset and shows its name in the display. */
  setStop(index: number): void;
  setVolume(volume: number): void;
  setSound(state: SoundState): void;
  setSkin(id: SkinId): void;
  /** Redraw the mini spectrum from pulse. Call once per animation frame; does nothing while hidden. */
  frame(): void;
  destroy(): void;
}

export type MountStereoBar = (host: HTMLElement, options: StereoBarOptions) => StereoBar;
