import { DEFAULTS, saveParams, type LabParams } from './tuning';
import './tuning.css';

// The ?debug tuning panel. Imported only in development (see mount.ts), so it never ships.
const RANGES: { key: keyof LabParams; label: string; min: number; max: number; step: number }[] = [
  { key: 'roadLength', label: 'Road length (vh)', min: 40, max: 300, step: 5 },
  { key: 'settleDistance', label: 'Settle distance (vh)', min: 0, max: 60, step: 1 },
  { key: 'settleTime', label: 'Settle time (s)', min: 0.1, max: 1.5, step: 0.05 },
  { key: 'soundDepth', label: 'Sound depth on road (0 off)', min: 0, max: 1, step: 0.05 },
  { key: 'smoothing', label: 'Camera smoothing (s)', min: 0, max: 1, step: 0.01 },
];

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

function mountTuning(form: HTMLFormElement, params: LabParams, onChange: (params: LabParams) => void) {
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

export function mountTuningPanel(params: LabParams, onChange: (params: LabParams) => void) {
  const toggle = Object.assign(document.createElement('button'), { id: 'tune-toggle', type: 'button', textContent: 'Tune' });
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'tune');
  const form = Object.assign(document.createElement('form'), { id: 'tune', hidden: true });
  form.setAttribute('aria-label', 'Tuning');
  document.body.append(toggle, form);
  mountTuning(form, params, onChange);
  toggle.addEventListener('click', () => {
    form.hidden = !form.hidden;
    toggle.setAttribute('aria-expanded', String(!form.hidden));
  });
}
