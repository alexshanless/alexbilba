import type { ClubProject } from '../projects/data';

// Project records (the Projects section). Four sleeves, one per client project,
// each with its disc peeking out. Picking one slides the disc out into the player
// and shows the project's details in their place. Plain DOM, no framework. The
// page owns what loading does (sound, the wall, the lights, the player's display);
// the crate only reports it.

export interface DiscShelfOptions {
  projects: readonly ClubProject[];
  /**
   * The player's play button, where a picked disc flies to (the player owns eject).
   * It may be off screen or hidden: then the disc loads without flying.
   */
  slot: HTMLElement;
  /** Shown under the sleeves (not with a record's details): the wall's pause button. */
  crateFooter?: HTMLElement;
  /** A record was loaded (its project id) or ejected (null). Not called by load()/eject() from the page. */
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

/** Mounts the crate into `host`, an empty element in the Projects section. */
export type MountDiscShelf = (host: HTMLElement, options: DiscShelfOptions) => DiscShelf;
