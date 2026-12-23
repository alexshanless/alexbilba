import type { ShowMode } from '../world/club/led';
import type { Skin } from '../world/skin';

// INTERFACE. Jobs may read this file but not change it.
//
// A skin changes the 3D worlds, the stereo bar, /clean and the visualizer
// style (SPEC 6). One token set per skin feeds all of them.

export type SkinId = 'cobalt' | 'tangerine' | 'jade' | 'blackout';
export const SKIN_IDS: readonly SkinId[] = ['cobalt', 'tangerine', 'jade', 'blackout'];
export const DEFAULT_SKIN: SkinId = 'cobalt';

/**
 * Colors for page UI (the bar, /clean), as CSS values. Rules:
 * - text and textSoft each reach 4.5:1 or better against bg and against surface;
 * - peak reaches 4.5:1 against bg (it may be used for large labels);
 * - accent is for icons and outlines only, never text;
 * - focus is a visible focus ring color, 3:1 or better against bg and surface.
 */
export interface SkinCss {
  bg: string;
  surface: string;
  text: string;
  textSoft: string;
  peak: string;
  accent: string;
  line: string;
  focus: string;
}

export interface SkinTokens {
  id: SkinId;
  name: string;
  /** The skin's own visualizer style (SPEC 6 table). */
  visualizer: ShowMode;
  /** Colors for the 3D worlds. */
  world: Skin;
  css: SkinCss;
}

/** The CSS custom property set by applySkinCss for each SkinCss key. */
export const SKIN_CSS_VARS: Record<keyof SkinCss, string> = {
  bg: '--skin-bg',
  surface: '--skin-surface',
  text: '--skin-text',
  textSoft: '--skin-text-soft',
  peak: '--skin-peak',
  accent: '--skin-accent',
  line: '--skin-line',
  focus: '--skin-focus',
};
