import type { MountFaderBank } from './types';
import './faders.css';

let bankCount = 0;

export const mountFaderBank: MountFaderBank = (host, options) => {
  const element = document.createElement('div');
  element.className = 'fader-bank';
  const prefix = 'stack-fader-' + ++bankCount + '-';
  const listeners = new AbortController();
  const channels = options.groups.map((group, index) => {
    const strip = document.createElement('div');
    strip.className = 'fader-strip';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.id = prefix + index;
    input.setAttribute('aria-orientation', 'vertical');
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = group.name;
    const stems = document.createElement('small');
    stems.id = input.id + '-stems';
    stems.textContent = group.stems.join(', ');
    input.setAttribute('aria-describedby', stems.id);
    const value = document.createElement('span');
    value.setAttribute('aria-hidden', 'true');
    function showValue() {
      value.textContent = input.value + '%';
      // The lit part of the groove.
      input.style.setProperty('--v', input.value + '%');
      input.setAttribute('aria-valuetext', input.value + ' percent');
    }
    input.addEventListener('input', () => {
      showValue();
      options.onChange(index, input.valueAsNumber / 100);
    }, { signal: listeners.signal });
    strip.append(label, input, value, stems);
    element.append(strip);
    return { input, showValue };
  });

  function setValues(values: readonly number[]) {
    channels.forEach(({ input, showValue }, index) => {
      const level = values[index];
      input.valueAsNumber = Number.isFinite(level) ? Math.round(100 * Math.max(0, Math.min(1, level))) : 100;
      showValue();
    });
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset';
  reset.addEventListener('click', () => {
    setValues(channels.map(() => 1));
    channels.forEach((_, index) => options.onChange(index, 1));
  }, { signal: listeners.signal });
  element.append(reset);
  setValues(options.values);
  host.append(element);
  return {
    element, setValues,
    destroy() {
      listeners.abort();
      element.remove();
    },
  };
};
