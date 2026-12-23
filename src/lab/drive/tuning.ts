import type { DriveParams } from '../../world/drive';

export interface LabParams extends DriveParams {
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
  camHeight: 5.2,
  camDistance: 13.5,
  lookAhead: 45,
  smoothing: 0.15,
  stopSpacing: 70,
  towerCount: 240,
  fogNear: 50,
  fogFar: 320,
  speedWiden: 8,
  roadLength: 80,
  settleDistance: 25,
  settleTime: 0.5,
  soundDepth: 0.6,
};

const RANGES: { key: keyof LabParams; label: string; min: number; max: number; step: number }[] = [
  { key: 'roadLength', label: 'Road length (vh)', min: 40, max: 300, step: 5 },
  { key: 'settleDistance', label: 'Settle distance (vh)', min: 0, max: 60, step: 1 },
  { key: 'settleTime', label: 'Settle time (s)', min: 0.1, max: 1.5, step: 0.05 },
  { key: 'soundDepth', label: 'Sound depth on road (0 off)', min: 0, max: 1, step: 0.05 },
  { key: 'smoothing', label: 'Car smoothing (s)', min: 0, max: 1, step: 0.01 },
  { key: 'speedWiden', label: 'Speed widening (deg)', min: 0, max: 25, step: 0.5 },
  { key: 'camHeight', label: 'Camera height', min: 0.8, max: 20, step: 0.1 },
  { key: 'camDistance', label: 'Camera distance', min: 3, max: 40, step: 0.1 },
  { key: 'lookAhead', label: 'Look ahead', min: 5, max: 150, step: 1 },
  { key: 'stopSpacing', label: 'Stop spacing (world)', min: 20, max: 200, step: 1 },
  { key: 'towerCount', label: 'Tower count', min: 20, max: 800, step: 10 },
  { key: 'fogNear', label: 'Fog near', min: 0, max: 300, step: 1 },
  { key: 'fogFar', label: 'Fog far', min: 20, max: 800, step: 1 },
];

// Bump the key when defaults change so old saved values do not hide them.
const STORAGE_KEY = 'lab-drive-params-v3';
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

function saveParams(params: LabParams) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
  } catch {
    // Storage blocked: values still apply for this visit.
  }
}

async function copyText(text: string, fallback: HTMLTextAreaElement): Promise<boolean> {
  // Over the local network the page is plain http, where navigator.clipboard is missing.
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea.
  }
  fallback.hidden = false;
  fallback.value = text;
  fallback.focus();
  fallback.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

export function mountTuning(form: HTMLFormElement, params: LabParams, onChange: (params: LabParams) => void) {
  const rows = RANGES.map(({ key, label, min, max, step }) => {
    const id = `tune-${key}`;
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label for="${id}">${label}</label><output for="${id}"></output>`;
    const input = Object.assign(document.createElement('input'), { type: 'range', id, min: String(min), max: String(max), step: String(step) });
    row.append(input);
    const output = row.querySelector('output')!;
    const sync = () => {
      input.value = String(params[key]);
      output.textContent = String(params[key]);
    };
    input.addEventListener('input', () => {
      params[key] = Number(input.value);
      output.textContent = input.value;
      saveParams(params);
      onChange(params);
    });
    form.append(row);
    return sync;
  });

  const buttons = document.createElement('div');
  buttons.className = 'buttons';
  const copy = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Copy values as JSON' });
  const reset = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Reset' });
  buttons.append(copy, reset);
  const fallback = Object.assign(document.createElement('textarea'), { hidden: true, rows: 8, readOnly: true });
  fallback.setAttribute('aria-label', 'Current values as JSON');
  form.append(buttons, fallback);

  const syncAll = () => rows.forEach((sync) => sync());

  copy.addEventListener('click', async () => {
    const ok = await copyText(JSON.stringify(params, null, 2), fallback);
    copy.textContent = ok ? 'Copied' : 'Select the text below';
    setTimeout(() => (copy.textContent = 'Copy values as JSON'), 2000);
  });
  reset.addEventListener('click', () => {
    Object.assign(params, DEFAULTS);
    saveParams(params);
    syncAll();
    onChange(params);
  });

  syncAll();
}
