import type { StackGroup } from '../content/types';

// INTERFACE. Jobs may read this file but not change it.
//
// Stack faders (SPEC 6 and 8): one labeled mixer fader per stack group. Each
// group names the stems it controls (StackGroup.stems). The page applies the
// levels to the sound and the 3D scene; the bank only shows and reports them.

export interface FaderBankOptions {
  /** The four stack groups, in content order. */
  groups: readonly StackGroup[];
  /** Starting levels, 0 to 1, one per group. */
  values: readonly number[];
  /** A fader moved: group index and its new level, 0 to 1. */
  onChange(index: number, value: number): void;
}

export interface FaderBank {
  readonly element: HTMLElement;
  /** Set from the page (no onChange call). */
  setValues(values: readonly number[]): void;
  destroy(): void;
}

/**
 * Mounts the faders into `host`, an empty element the page puts in the
 * Stack section. The group names and tool lists stay as page text.
 */
export type MountFaderBank = (host: HTMLElement, options: FaderBankOptions) => FaderBank;
