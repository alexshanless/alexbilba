// Content shapes shared by every version of the site (party, clean, simple).
// Copy lives only in site.ts; no version keeps its own.

export const STEMS = ['kick', 'bass', 'hat', 'clap', 'pad', 'arp', 'lead'] as const;
export type Stem = (typeof STEMS)[number];
export type StemMix = Record<Stem, number>;

export type SectionId = 'intro' | 'buildcore' | 'projects' | 'stack' | 'approach' | 'contact';

export interface Link {
  label: string;
  href: string;
}

/** A button that moves to another section rather than leaving the page. */
export interface Jump {
  label: string;
  to: SectionId;
}

/** How the track changes while a project's disc is loaded. */
export interface TrackVariant {
  /** Semitones to move every pitched stem. */
  transpose: number;
  /** Which chord tone the arp plays on each sixteenth, cycling. Tones 0 to 3, low to high. */
  arp: readonly number[];
}

export interface Project {
  id: string;
  year: number;
  name: string;
  summary: string;
  href: string;
  /** The key and arp its disc plays. */
  sound: TrackVariant;
}

export interface StackGroup {
  name: string;
  /** The stems this group's mixer fader controls. */
  stems: Stem[];
  tools: string[];
}

export interface Step {
  name: string;
  summary: string;
}

export interface Role {
  org: string;
  title: string;
  terms: string;
  from: string;
  to: string;
  note?: string;
}

interface SectionBase {
  id: SectionId;
  /** Short name for the stereo display and preset labels. */
  track: string;
  title: string;
  /** Stem levels while this section is playing. */
  mix: StemMix;
}

export type Section =
  | (SectionBase & { id: 'intro'; lede: string; /** One line on why the portfolio is a club night. */ why: string; jumps: Jump[] })
  | (SectionBase & { id: 'buildcore'; lede: string; links: Link[] })
  | (SectionBase & { id: 'projects'; projects: Project[] })
  | (SectionBase & { id: 'stack'; groups: StackGroup[] })
  | (SectionBase & { id: 'approach'; steps: Step[] })
  | (SectionBase & { id: 'contact'; email: string; lede: string });

export interface Person {
  name: string;
  tagline: string;
  location: string;
  timezone: string;
  email: string;
  availability: string;
  social: Link[];
  studio: string;
}

export interface SiteContent {
  person: Person;
  sections: Section[];
  /** Shown on /simple only. Not yet confirmed for launch. */
  roles: Role[];
  services: string[];
}
