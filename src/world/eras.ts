// INTERFACE. Jobs may read this file but not change it.
//
// The club's LED wall is a trip through equalizer history: one era per
// section, in section order. Detail and smoothness grow from one to the next.
// The era sets shape, resolution and motion; the skin sets color. Every
// design is original: no real product names, logos or copied interfaces.
// No three.js here: /clean reads this list too.

export type EraId = 'matrix' | 'pixel' | 'player' | 'glass' | 'flat' | 'flow';

export interface Era {
  id: EraId;
  /** Shown in small text on the wall. */
  year: string;
  /** A plain name for the era, for labels and alt text. */
  name: string;
  /** What the wall shows in this era, for anyone drawing a frozen frame of it. */
  look: string;
}

export const ERAS: readonly Era[] = [
  {
    id: 'matrix',
    year: '2000',
    name: 'Car stereo',
    look: 'A very coarse grid of round dots. Chunky segmented spectrum bars with a falling peak cap on each. Motion steps, it does not glide.',
  },
  {
    id: 'pixel',
    year: '2002',
    name: 'Animated car display',
    look: 'A small square-pixel screen with visible gaps, two or three shades. A looping pixel movie: a tower crane lowers blocks and a building rises floor by floor.',
  },
  {
    id: 'player',
    year: '2004',
    name: 'Desktop music player',
    look: 'A CD spinning in the middle of a circular spectrum: bars around a ring, with soft trails behind them on a dark gradient.',
  },
  {
    id: 'glass',
    year: '2008',
    name: 'Glossy',
    look: 'Four rounded glass meter tubes with a shine on top and a mirror reflection on a glossy floor below. Their levels follow the four faders.',
  },
  {
    id: 'flat',
    year: '2014',
    name: 'Flat',
    look: 'A flat color field, no gradients or glow. One clean, sharp waveform line with a moving playhead and four markers: the four project steps.',
  },
  {
    id: 'flow',
    year: 'Today',
    name: 'Today',
    look: 'Smooth, full-resolution ribbons of light and flowing particles that react to the music and spill off the screen into the room.',
  },
];

/** The era shown at a section, by section index. */
export const eraAt = (section: number) => ERAS[Math.min(ERAS.length - 1, Math.max(0, Math.round(section)))];
