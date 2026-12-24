import type { Pulse } from '../pulse/pulse';
import type { SkinId, SkinTokens } from '../skins/types';

// INTERFACE. Jobs may read this file but not change it.
//
// The stereo bar (SPEC 6): fixed at the bottom in party mode. Plain DOM, no
// framework. The page owns the state; the bar shows it and reports input.
//
// Layout contract with the page (src/party/mount.ts):
// - The page lays out text and scene above `element`'s top edge and reads
//   --bar-height on <html>. Both must describe the bar at rest: on phones,
//   the collapsed row. Opening the phone panel must not move `element`'s top
//   or change --bar-height; the panel overlays the scene above the row.
// - The bar never scrolls the page. Opening and closing it leaves scrollY alone.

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
  readonly slots: { jog: HTMLElement; pads: HTMLElement; disc: HTMLElement };
  /** The current stop: highlights its preset and shows its name in the display. */
  setStop(index: number): void;
  /**
   * A disc is loaded (its name) or ejected (null). While one is loaded the
   * display shows its name in place of the section name. `slots.disc` is
   * where a loading disc flies to and where its eject control lives; it is
   * visible whenever the display is, on phones too.
   */
  setDisc(name: string | null): void;
  setVolume(volume: number): void;
  setSound(state: SoundState): void;
  setSkin(id: SkinId): void;
  /**
   * The LED wall's era (src/world/eras.ts), by index. The mini display draws
   * in the same era's style. The page calls it when the wall's era changes.
   */
  setEra(index: number): void;
  /** Redraw the mini spectrum from pulse. Call once per animation frame; does nothing while hidden. */
  frame(): void;
  destroy(): void;
}

export type MountStereoBar = (host: HTMLElement, options: StereoBarOptions) => StereoBar;
