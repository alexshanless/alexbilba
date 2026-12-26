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

// Bump the key when defaults change so old saved values do not hide them.
const STORAGE_KEY = 'lab-drive-params-v4';
try {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('lab-drive-params') && key !== STORAGE_KEY) localStorage.removeItem(key);
  }
} catch {
  // Storage blocked: nothing to clear.
}

export function loadParams(): LabParams {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<LabParams> | null;
    if (saved && typeof saved === 'object') return { ...DEFAULTS, ...saved };
  } catch {
    // Storage blocked or bad JSON: use the defaults.
  }
  return { ...DEFAULTS };
}

export function saveParams(params: LabParams) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
  } catch {
    // Storage blocked: values still apply for this visit.
  }
}
