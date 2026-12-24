import { createKnob } from './knob';
import type { Pulse } from '../pulse/pulse';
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

/**
 * The mini display in the style of the wall's era (src/world/eras.ts):
 * coarse dots, square pixels, a ring, glass tubes, a flat wave, smooth ribbons.
 */
function drawMini(g: CanvasRenderingContext2D, w: number, h: number, era: number, pulse: Pulse, color: string, time: number) {
  const levels = pulse.levels;
  const level = (i: number, n: number) => levels[Math.floor((i / n) * levels.length * 0.85)];
  g.clearRect(0, 0, w, h);
  g.fillStyle = color;
  g.strokeStyle = color;
  if (era <= 1) {
    // 2000: round dots, 8 by 3 per bar. 2002: square pixels with gaps.
    const cell = era === 0 ? h / 5 : h / 9;
    const cols = Math.floor(w / cell);
    const rows = Math.floor(h / cell);
    for (let x = 0; x < cols; x++) {
      const lit = Math.round(level(era === 0 ? Math.floor(x / 2) : x, era === 0 ? cols / 2 : cols) * rows);
      for (let y = 0; y < rows; y++) {
        g.globalAlpha = rows - y <= lit ? 1 : 0.18;
        if (era === 0) {
          if (x % 3 === 2) continue;
          g.beginPath();
          g.arc((x + 0.5) * cell, (y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
          g.fill();
        } else g.fillRect(x * cell, y * cell, cell * 0.8, cell * 0.8);
      }
    }
  } else if (era === 2) {
    // 2004: a small ring of bars around a disc.
    const cx = w / 2;
    const cy = h / 2;
    const r = h * 0.22;
    g.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + time * 0.4;
      const len = 2 + level(i < 12 ? i : 23 - i, 12) * h * 0.26;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len));
      g.stroke();
    }
    g.globalAlpha = 0.5;
    g.beginPath();
    g.arc(cx, cy, r * 0.75, 0, Math.PI * 2);
    g.fill();
  } else if (era === 3) {
    // 2008: four rounded glass tubes with a shine.
    const tw = w / 9;
    for (let i = 0; i < 4; i++) {
      const x = tw * (1 + i * 2);
      const fill = (0.2 + 0.8 * level(i * 2, 8)) * h * 0.86;
      g.globalAlpha = 0.25;
      g.beginPath();
      g.roundRect(x, h * 0.07, tw, h * 0.86, tw / 2);
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.roundRect(x, h * 0.93 - fill, tw, fill, tw / 2);
      g.fill();
    }
  } else if (era === 4) {
    // 2014: one sharp line and a playhead.
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const i = Math.floor((x / w) * pulse.wave.length);
      g.lineTo(x, h / 2 + pulse.wave[i] * h * 0.4);
    }
    g.stroke();
    g.fillRect(((pulse.beat % 16) / 16) * w, 0, 2, h);
  } else {
    // Today: smooth overlapping ribbons.
    g.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      g.globalAlpha = 0.45 + 0.2 * k;
      g.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const u = x / w;
        g.lineTo(x, h / 2 + Math.sin(u * 6 + time * (1 + k * 0.4) + k * 2) * h * (0.15 + 0.25 * pulse.level));
      }
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

export const mountStereoBar: MountStereoBar = (host, options) => {
  const element = group('Stereo controls', 'stereo-bar');
  const knob = createKnob(options.onVolume);
  const display = document.createElement('div');
  display.className = 'stereo-lcd';
  const title = document.createElement('strong');
  title.setAttribute('aria-live', 'polite');
  const mini = document.createElement('canvas');
  mini.width = 128;
  mini.height = 48;
  mini.setAttribute('aria-hidden', 'true');
  const disc = document.createElement('div');
  disc.className = 'stereo-disc';
  disc.setAttribute('role', 'group');
  disc.setAttribute('aria-label', 'Disc slot');
  display.append(disc, title, mini);

  const sound = button('', options.onSoundButton);
  const playback = group('Playback', 'stereo-playback');
  sound.className = 'stereo-sound';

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
      summary.focus({ preventScroll: true });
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
  const controls = group('Deck controls', 'stereo-controls');
  controls.id = 'stereo-controls-' + pickerCount;
  const phone = matchMedia('(max-width: 899px)');
  const more = button('⌃', () => {
    if (controls.hidden) {
      controls.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      knob.element.focus({ preventScroll: true });
    } else {
      closePanel();
    }
  });
  more.className = 'stereo-more';
  more.setAttribute('aria-label', 'More controls');
  more.setAttribute('aria-controls', controls.id);

  function closePanel() {
    picker.open = false;
    // Closing through the toy's toggle also releases its document hotkeys.
    pads.querySelector<HTMLButtonElement>('.toy-panel > button[aria-expanded="true"]')?.click();
    controls.hidden = true;
    more.setAttribute('aria-expanded', 'false');
  }

  function layout() {
    if (phone.matches) {
      closePanel();
      controls.replaceChildren(knob.element, picker, jog, pads);
      playback.replaceChildren(sound, display, steps, more);
      element.replaceChildren(controls, playback);
    } else {
      controls.hidden = false;
      playback.replaceChildren(knob.element, display, sound);
      controls.replaceChildren(jog, presets, picker, pads);
      element.replaceChildren(playback, controls);
    }
  }
  layout();
  phone.addEventListener('change', layout, { signal: listeners.signal });
  document.addEventListener('pointerdown', event => {
    const target = event.target as Node;
    if (!picker.contains(target)) picker.open = false;
    if (phone.matches && !controls.hidden && !element.contains(target)) closePanel();
  }, { signal: listeners.signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && phone.matches && !controls.hidden) {
      event.preventDefault();
      closePanel();
      more.focus({ preventScroll: true });
    }
  }, { capture: true, signal: listeners.signal });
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
  let era = 0;
  let spin = 0;
  function setEra(index: number) {
    era = index;
    still = false;
  }
  function frame() {
    if (!ctx || document.hidden || phone.matches || (reduced.matches && still)) return;
    still = reduced.matches;
    color ||= getComputedStyle(mini).color;
    drawMini(ctx, mini.width, mini.height, era, options.pulse, color, still ? 0 : (spin += 1 / 60));
  }

  function setSound(state: SoundState) {
    sound.textContent = soundLabels[state];
  }
  setStop(0);
  knob.setVolume(options.volume);
  setSkin(options.skin);
  setSound(options.sound);
  return {
    element, slots: { jog, pads, disc }, setStop, setDisc, setSound, setSkin, setEra, setVolume: knob.setVolume, frame,
    destroy() {
      listeners.abort();
      observer.disconnect();
      element.remove();
      root.style.removeProperty('--bar-height');
    },
  };
};
