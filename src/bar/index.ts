import { createKnob } from './knob';
import type { MountStereoBar, SoundState } from './types';
import type { SkinId } from '../skins/types';
import './bar.css';

let pickerCount = 0;

const soundLabels: Record<SoundState, string> = {
  locked: 'Sound on', on: 'Mute', muted: 'Unmute', failed: 'No sound',
};

function group(label: string, className: string) {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', label);
  return el;
}

function button(text: string, click: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.onclick = click;
  return el;
}

export const mountStereoBar: MountStereoBar = (host, options) => {
  const element = group('Stereo controls', 'stereo-bar');
  const knob = createKnob(options.onVolume);
  const display = document.createElement('div');
  display.className = 'stereo-lcd';
  const title = document.createElement('strong');
  title.setAttribute('aria-live', 'polite');
  const mini = document.createElement('canvas');
  mini.width = 48;
  mini.height = 16;
  mini.setAttribute('aria-hidden', 'true');
  const disc = document.createElement('div');
  disc.className = 'stereo-disc';
  disc.setAttribute('role', 'group');
  disc.setAttribute('aria-label', 'Disc slot');
  display.append(disc, title, mini);

  const sound = button('', options.onSoundButton);
  const playback = group('Playback', 'stereo-playback');
  playback.append(knob.element, display, sound);

  const jog = group('Jog wheel', 'stereo-slot');
  const pads = group('Drum pads', 'stereo-slot');
  const presets = group('Section presets', 'stereo-presets');
  const keys = options.stops.map((name, index) => {
    const key = button(String(index + 1), () => options.onStop(index));
    key.setAttribute('aria-label', (index + 1) + '. ' + name);
    presets.append(key);
    return key;
  });
  let stop = 0;
  const steps = group('Sections', 'stereo-steps');
  const prev = button('‹', () => options.onStop(stop - 1));
  const next = button('›', () => options.onStop(stop + 1));
  prev.setAttribute('aria-label', 'Previous section');
  next.setAttribute('aria-label', 'Next section');
  steps.append(prev, next);
  let discName: string | null = null;
  function showTitle() {
    title.textContent = discName ?? options.stops[stop] ?? '';
    title.title = title.textContent;
  }
  function setDisc(name: string | null) {
    discName = name;
    display.classList.toggle('has-disc', name !== null);
    showTitle();
  }
  function setStop(index: number) {
    stop = Math.min(keys.length - 1, Math.max(0, Math.trunc(index)));
    showTitle();
    keys.forEach((key, i) => {
      if (i === stop) key.setAttribute('aria-current', 'true');
      else key.removeAttribute('aria-current');
    });
    prev.disabled = stop <= 0;
    next.disabled = stop >= keys.length - 1;
  }

  const picker = document.createElement('details');
  picker.className = 'stereo-picker';
  const summary = document.createElement('summary');
  summary.textContent = 'Skin';
  const choices = group('Skin', 'stereo-choices');
  choices.setAttribute('role', 'radiogroup');
  picker.append(summary, choices);
  const radioName = 'skin-' + ++pickerCount;
  const radios = options.skins.map(skin => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = radioName;
    radio.value = skin.id;
    radio.onchange = () => options.onSkin(skin.id);
    const swatch = document.createElement('i');
    swatch.style.setProperty('--skin-bg', skin.css.bg);
    label.append(radio, swatch, skin.name);
    choices.append(label);
    return radio;
  });
  picker.onkeydown = event => {
    if (event.key === 'Escape' && picker.open) {
      picker.open = false;
      summary.focus();
    }
  };
  // Keyboard: Tab out of the picker closes it. A press on a label moves focus
  // to nothing first, so only close when focus lands somewhere else; presses
  // outside are handled by the pointerdown listener below.
  picker.addEventListener('focusout', event => {
    const next = event.relatedTarget as Node | null;
    if (next && !picker.contains(next)) picker.open = false;
  });
  const listeners = new AbortController();
  document.addEventListener('pointerdown', event => {
    if (!picker.contains(event.target as Node)) picker.open = false;
  }, { signal: listeners.signal });

  const controls = group('Deck controls', 'stereo-controls');
  controls.append(jog, presets, steps, picker, pads);
  element.append(playback, controls);
  host.append(element);

  const root = document.documentElement;
  const reportHeight = () => root.style.setProperty('--bar-height', element.offsetHeight + 'px');
  const observer = new ResizeObserver(reportHeight);
  reportHeight();
  observer.observe(element, { box: 'border-box' });

  const ctx = mini.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let color = '';
  let still = false;
  function setSkin(id: SkinId) {
    for (const radio of radios) radio.checked = radio.value === id;
    color = '';
    still = false;
  }
  function frame() {
    if (!ctx || document.hidden || (reduced.matches && still)) return;
    still = reduced.matches;
    color ||= getComputedStyle(mini).color;
    ctx.clearRect(0, 0, mini.width, mini.height);
    ctx.fillStyle = color;
    const levels = options.pulse.levels;
    for (let i = 0; i < 12; i++) {
      const level = levels[Math.floor(i * levels.length / 12)];
      const height = Math.max(1, Math.round(level * mini.height));
      ctx.fillRect(i * 4, mini.height - height, 3, height);
    }
  }

  function setSound(state: SoundState) {
    sound.textContent = soundLabels[state];
  }
  setStop(0);
  knob.setVolume(options.volume);
  setSkin(options.skin);
  setSound(options.sound);
  return {
    element, slots: { jog, pads, disc }, setStop, setDisc, setSound, setSkin, setVolume: knob.setVolume, frame,
    destroy() {
      listeners.abort();
      observer.disconnect();
      element.remove();
      root.style.removeProperty('--bar-height');
    },
  };
};
