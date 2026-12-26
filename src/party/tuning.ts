import type { WorldParams } from '../world/types';

export interface LabParams extends WorldParams {
  /** Scroll for one stretch of road between stops, in % of the small viewport height. */
  roadLength: number;
  /** Idle this close to a stop (% of small viewport height) and the page settles into it. */
  settleDistance: number;
  /** Seconds a full-distance settle takes. Shorter ones are quicker. */
  settleTime: number;
  /** How much the sound thins and closes between stops. 0 is off. */
  soundDepth: number;
}

export const DEFAULTS: LabParams = {
  smoothing: 0.15,
  roadLength: 80,
  settleDistance: 25,
  settleTime: 0.5,
  soundDepth: 0.6,
};

/** The drive's settings: fixed, the same for every visitor. */
export function loadParams(): LabParams {
  return { ...DEFAULTS };
}
