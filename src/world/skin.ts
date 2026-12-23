import { Color } from 'three';

// The active skin: every color the world draws with. SPEC.md gives the four
// base colors per skin; the rest are shades derived by eye for the 3D scenes.
// Only Cobalt exists so far.

export interface Skin {
  name: string;
  /** Background and sky. */
  background: string;
  /** Lit slabs, lit LED dots, beams. */
  lit: string;
  /** Peak caps, brightest highlights. */
  peak: string;
  /** Small details only: icons, a lamp, a logo. Never text. */
  accent: string;
  /** Darker shade of the background: floors, cabinets. */
  deep: string;
  /** Near-black of the same hue: silhouettes, the LED screen between dots. */
  ink: string;
  /** Unlit LED dots and other dim fills. */
  dim: string;
}

export const COBALT: Skin = {
  name: 'Cobalt',
  background: '#1222d6',
  lit: '#7f9bff',
  peak: '#d6f4ff',
  accent: '#ff5a3c',
  deep: '#0a1590',
  ink: '#040a3c',
  dim: '#1b2bb0',
};

export const color = (hex: string) => new Color(hex);
