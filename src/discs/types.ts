import type { Project } from '../content/types';

// INTERFACE. Jobs may read this file but not change it.
//
// Project CDs (SPEC 6 and 8). Four discs, one per client project, shown in
// the Projects section. Plain DOM, no framework. The page owns what loading
// a disc does (sound, 3D scene, bar display); the shelf only reports it.

export interface DiscShelfOptions {
  /** The four client projects, in content order. */
  projects: readonly Project[];
  /**
   * The stereo bar's disc slot (StereoBar.slots.disc). A loading disc flies
   * here; the shelf puts the loaded disc's eject control inside it. The slot
   * may be off screen or hidden: then the disc loads without flying.
   */
  slot: HTMLElement;
  /** A disc was loaded (its project id) or ejected (null). Not called by load()/eject() from the page. */
  onChange(projectId: string | null): void;
}

export interface DiscShelf {
  readonly element: HTMLElement;
  /** The loaded project's id, or null. */
  readonly loaded: string | null;
  /** Load from the page (no onChange call). Unknown ids are ignored. */
  load(projectId: string): void;
  /** Eject from the page (no onChange call). */
  eject(): void;
  destroy(): void;
}

/**
 * Mounts the shelf into `host`, an empty element the page puts in the
 * Projects section after the project list. The list itself (year, name,
 * summary, link) is the page's and stays readable without any disc.
 */
export type MountDiscShelf = (host: HTMLElement, options: DiscShelfOptions) => DiscShelf;
