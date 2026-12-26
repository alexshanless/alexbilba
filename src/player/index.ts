import type { SkinId } from '../skins/types';
import type { Player, PlayerDisc, PlayerOptions, SoundState } from './types';
import { drawWave, playheadX, sectionShapes, segments, type WaveState } from './wave';
import './player.css';

// The player: play/pause and the section on the left, the six sections as one
// waveform in the middle (click one to go there), volume and the Deck on the
// right. On phones: previous, play, next, the section name (tap for all six),
// a slim progress line with six marks, and the Deck as a bottom sheet.

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5.5 8.5 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5.5 6.5 6.5L9 18.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15 9a4.2 4.2 0 0 1 0 6M17.5 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  eject: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5 5 13h14zM5 16h14v2.5H5z" fill="currentColor"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/** Gap between section segments on the waveform, px. */
const GAP = 10;

let count = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
}
function button(className: string, label: string, html = '') {
  const b = el('button', className, html);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  return b;
}

export function mountPlayer(host: HTMLElement, options: PlayerOptions): Player {
  const id = ++count;
  const phone = matchMedia('(max-width: 899px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;

  const element = el('div', 'player');
  element.setAttribute('role', 'region');
  element.setAttribute('aria-label', 'Player');
  const glass = el('div', 'pl-glass');

  // ---- play/pause: a tray, or the loaded record ----
  const discBox = el('div', 'pl-disc');
  const play = button('pl-play', 'Play sound');
  const art = el('span', 'pl-art');
  art.setAttribute('aria-hidden', 'true');
  const glyph = el('span', 'pl-glyph', ICON.play);
  play.append(art, glyph);
  const eject = button('pl-eject', 'Eject', ICON.eject);
  eject.hidden = true;
  discBox.append(play, eject);

  // ---- phone: previous and next ----
  const prev = button('pl-step pl-prev', 'Previous section', ICON.prev);
  const next = button('pl-step pl-next', 'Next section', ICON.next);

  // ---- the section name (a button: it opens the list of all six) ----
  const nameButton = button('pl-name', '');
  nameButton.setAttribute('aria-haspopup', 'dialog');
  nameButton.setAttribute('aria-expanded', 'false');
  const kicker = el('span', 'pl-kicker');
  const name = el('span', 'pl-title');
  const nameUp = el('span', 'pl-name-up', ICON.up);
  nameButton.append(kicker, name, nameUp);
  // Announced on change, not on every frame.
  const live = el('span', 'pl-sr');
  live.setAttribute('aria-live', 'polite');

  // ---- the waveform: six segments, each a button ----
  const wave = el('div', 'pl-wave');
  wave.setAttribute('role', 'group');
  wave.setAttribute('aria-label', 'Sections');
  const canvas = el('canvas', 'pl-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const head = el('span', 'pl-head');
  head.setAttribute('aria-hidden', 'true');
  const segButtons = options.sections.map((section, i) => {
    const b = button('pl-seg', '', `<span>${section}</span>`);
    b.addEventListener('click', () => options.onStop(i), { signal });
    return b;
  });
  wave.append(canvas, ...segButtons, head);

  // ---- phone: a slim progress line with six marks ----
  const progress = el('div', 'pl-progress');
  progress.setAttribute('aria-hidden', 'true');
  const progressFill = el('i');
  progress.append(progressFill, ...options.sections.slice(1).map((_, i) => {
    const mark = el('b');
    mark.style.left = `${((i + 1) / options.sections.length) * 100}%`;
    return mark;
  }));

  // ---- volume ----
  const volume = el('label', 'pl-volume');
  const slider = el('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.step = '1';
  slider.setAttribute('aria-label', 'Volume');
  volume.append(el('span', 'pl-volume-icon', ICON.volume), slider);
  const fillVolume = () => slider.style.setProperty('--v', `${slider.value}%`);
  slider.addEventListener('input', () => {
    fillVolume();
    options.onVolume(Number(slider.value) / 100);
  }, { signal });

  // ---- the Deck: jog wheel, pads, skins, eject ----
  const deckButton = button('pl-deck', '', 'Deck');
  deckButton.setAttribute('aria-expanded', 'false');
  const panel = el('div', 'pl-panel');
  panel.id = `pl-panel-${id}`;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Deck');
  panel.hidden = true;
  deckButton.setAttribute('aria-controls', panel.id);
  const jog = el('div', 'pl-jog');
  jog.setAttribute('role', 'group');
  jog.setAttribute('aria-label', 'Jog wheel');
  const pads = el('div', 'pl-pads');
  pads.setAttribute('role', 'group');
  pads.setAttribute('aria-label', 'Drum pads');
  const side = el('div', 'pl-panel-side');
  const padBox = el('div', 'pl-panel-pads');
  const skinGroup = el('div', 'pl-skins');
  skinGroup.setAttribute('role', 'radiogroup');
  skinGroup.setAttribute('aria-label', 'Skin');
  const radioName = `pl-skin-${id}`;
  const radios = options.skins.map((skin) => {
    const label = el('label', 'pl-skin');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = radioName;
    radio.value = skin.id;
    radio.addEventListener('change', () => options.onSkin(skin.id as SkinId), { signal });
    const swatch = el('i');
    swatch.style.background = skin.css.bg;
    const text = el('span', 'pl-sr');
    text.textContent = skin.name;
    label.title = skin.name;
    label.append(radio, swatch, text);
    skinGroup.append(label);
    return radio;
  });
  const panelEject = button('pl-panel-eject', '', `${ICON.eject}<span>Eject</span>`);
  panelEject.hidden = true;
  const panelVolumeSlot = el('div', 'pl-panel-volume');
  const skinTitle = el('p', 'pl-panel-title', 'Skin');
  const padTitle = el('p', 'pl-panel-title', 'Pads');
  padBox.append(padTitle, pads);
  side.append(skinTitle, skinGroup, panelEject);
  panel.append(jog, padBox, side, panelVolumeSlot);

  // ---- the section list (phones; also from the name on desktop) ----
  const list = el('div', 'pl-list');
  list.id = `pl-list-${id}`;
  list.setAttribute('role', 'dialog');
  list.setAttribute('aria-label', 'Sections');
  list.hidden = true;
  nameButton.setAttribute('aria-controls', list.id);
  const listButtons = options.sections.map((section, i) => {
    const b = button('pl-list-item', '', `<span class="pl-list-n">${i + 1}</span><span>${section}</span>`);
    b.addEventListener('click', () => {
      closeList(false);
      options.onStop(i);
      nameButton.focus({ preventScroll: true });
    }, { signal });
    list.append(b);
    return b;
  });

  const right = el('div', 'pl-right');
  glass.append(discBox, prev, next, nameButton, wave, progress, right);
  right.append(volume, deckButton);
  element.append(glass, live, panel, list);
  host.append(element);

  // ---- phone or desktop: the volume moves into the Deck on phones ----
  function layout() {
    if (phone.matches) {
      panelVolumeSlot.append(volume);
      element.prepend(panel, list);
    } else {
      right.prepend(volume);
      element.append(panel, list);
    }
    sizeCanvas();
    if (!panel.hidden) place();
  }

  // ---- state ----
  let stop = 0;
  let road = 0;
  let disc: PlayerDisc | null = null;
  let sound: SoundState = options.sound;
  let pads_: { open(): void; close(): void } | null = null;
  const state: WaveState = { shapes: null, road: 0, current: 0, accent: '#ff5a3c', time: 0, motion: 0 };
  let dirty = true;
  let lastTime = 0;

  function showName() {
    kicker.textContent = disc ? 'Now playing' : 'Section';
    name.textContent = disc ? disc.name : options.sections[stop];
    nameButton.setAttribute('aria-label', `${disc ? `Now playing ${disc.name}, ` : ''}section ${stop + 1} of ${options.sections.length}: ${options.sections[stop]}. Show all sections`);
  }

  function setStop(index: number) {
    const next_ = Math.min(options.sections.length - 1, Math.max(0, Math.trunc(index)));
    const changed = next_ !== stop;
    stop = next_;
    state.current = stop;
    segButtons.forEach((b, i) => {
      b.setAttribute('aria-label', `${options.sections[i]}${i === stop ? ', current section' : ''}`);
      if (i === stop) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    listButtons.forEach((b, i) => (i === stop ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    prev.disabled = stop <= 0;
    next.disabled = stop >= options.sections.length - 1;
    showName();
    if (changed) live.textContent = options.sections[stop];
    dirty = true;
  }

  function setSound(next_: SoundState) {
    sound = next_;
    const playing = sound === 'on';
    glyph.innerHTML = playing ? ICON.pause : ICON.play;
    play.disabled = sound === 'failed';
    play.setAttribute('aria-label', sound === 'failed' ? 'Sound unavailable' : playing ? 'Pause sound' : 'Play sound');
    element.classList.toggle('is-playing', playing);
  }

  function setDisc(next_: PlayerDisc | null) {
    disc = next_;
    element.classList.toggle('has-disc', !!disc);
    if (disc) {
      play.style.setProperty('--sleeve', disc.sleeve);
      play.style.setProperty('--sleeve-ink', disc.ink);
    }
    eject.hidden = panelEject.hidden = !disc;
    if (disc) {
      eject.setAttribute('aria-label', `Eject ${disc.name}`);
      panelEject.setAttribute('aria-label', `Eject ${disc.name}`);
    }
    showName();
  }

  // ---- the canvas: sized to the waveform, drawn when something changed ----
  let cssW = 0;
  let cssH = 0;
  function sizeCanvas() {
    const rect = wave.getBoundingClientRect();
    cssW = Math.round(rect.width);
    cssH = Math.round(rect.height);
    if (!cssW || !cssH) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(cssW * ratio);
    canvas.height = Math.round(cssH * ratio);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
    segments(cssW, segButtons.length, GAP).forEach((seg, i) => {
      segButtons[i].style.left = `${seg.x}px`;
      segButtons[i].style.width = `${seg.w}px`;
    });
    dirty = true;
  }
  new ResizeObserver(sizeCanvas).observe(wave);

  function frame() {
    const now = performance.now() / 1000;
    const dt = lastTime ? Math.min(0.1, now - lastTime) : 0;
    lastTime = now;
    // The bars ripple with the music and, paused, settle with the room (pulse.rest).
    const calm = 1 - options.pulse.rest;
    const moving = (sound === 'on' || sound === 'paused') && calm > 0.001 && !reduced.matches && !document.hidden;
    if (moving) {
      state.time += dt * calm;
      state.motion = (0.35 + 0.65 * options.pulse.level) * calm;
      dirty = true;
    } else if (state.motion !== 0) {
      state.motion = 0;
      dirty = true;
    }
    if (Math.abs(state.road - road) > 0.0005) {
      state.road = road;
      dirty = true;
    }
    const fraction = (road + 0.5) / options.sections.length;
    progressFill.style.width = `${(fraction * 100).toFixed(2)}%`;
    if (!dirty || phone.matches || !cssW) return;
    dirty = false;
    const g = canvas.getContext('2d');
    if (!g) return;
    const segs = segments(cssW, segButtons.length, GAP);
    // Labels sit on top; the bars fill the space below them.
    drawWave(g, cssW, cssH - 26, 24, segs, state);
    head.style.transform = `translateX(${playheadX(road, segs).toFixed(1)}px)`;
  }

  // ---- the Deck and the list: open, close, place ----
  function place() {
    if (phone.matches) {
      panel.style.left = panel.style.right = panel.style.bottom = '';
      return;
    }
    // Keep off the text; of what is left, the spot that covers least of the LED wall.
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const bar = glass.getBoundingClientRect();
    const top = bar.top - 12 - height;
    const avoid = options.avoid?.() ?? { text: null, wall: null };
    const min = Math.max(16, (avoid.text?.right ?? 0) + 24);
    const max = innerWidth - 16 - width;
    let best = max;
    let bestCover = Infinity;
    const wall = avoid.wall;
    for (let x = Math.min(min, max); x <= max; x += 16) {
      let cover = 0;
      if (wall) {
        const xs = [wall[0], wall[2], wall[4], wall[6]];
        const ys = [wall[1], wall[3], wall[5], wall[7]];
        const w = Math.max(0, Math.min(x + width, Math.max(...xs)) - Math.max(x, Math.min(...xs)));
        const h = Math.max(0, Math.min(top + height, Math.max(...ys)) - Math.max(top, Math.min(...ys)));
        cover = w * h;
      }
      if (cover < bestCover - 1) {
        bestCover = cover;
        best = x;
      }
    }
    panel.style.left = `${Math.round(best)}px`;
    panel.style.bottom = `${Math.round(innerHeight - bar.top + 12)}px`;
  }

  function openDeck() {
    closeList(false);
    panel.hidden = false;
    deckButton.setAttribute('aria-expanded', 'true');
    element.classList.add('deck-open');
    pads_?.open();
    place();
    (panel.querySelector<HTMLElement>('button, input') ?? panel).focus({ preventScroll: true });
  }
  function closeDeck(focus: boolean) {
    if (panel.hidden) return;
    panel.hidden = true;
    deckButton.setAttribute('aria-expanded', 'false');
    element.classList.remove('deck-open');
    pads_?.close();
    if (focus) deckButton.focus({ preventScroll: true });
  }
  function openList() {
    closeDeck(false);
    list.hidden = false;
    nameButton.setAttribute('aria-expanded', 'true');
    if (!phone.matches) {
      const rect = nameButton.getBoundingClientRect();
      list.style.left = `${Math.round(rect.left)}px`;
      list.style.bottom = `${Math.round(innerHeight - glass.getBoundingClientRect().top + 12)}px`;
    } else list.style.left = list.style.bottom = '';
    listButtons[stop].focus({ preventScroll: true });
  }
  function closeList(focus: boolean) {
    if (list.hidden) return;
    list.hidden = true;
    nameButton.setAttribute('aria-expanded', 'false');
    if (focus) nameButton.focus({ preventScroll: true });
  }

  play.addEventListener('click', () => options.onSoundButton(), { signal });
  for (const b of [eject, panelEject]) b.addEventListener('click', () => {
    options.onEject();
    play.focus({ preventScroll: true });
  }, { signal });
  prev.addEventListener('click', () => options.onStop(stop - 1), { signal });
  next.addEventListener('click', () => options.onStop(stop + 1), { signal });
  deckButton.addEventListener('click', () => (panel.hidden ? openDeck() : closeDeck(true)), { signal });
  nameButton.addEventListener('click', () => (list.hidden ? openList() : closeList(true)), { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!panel.hidden) {
      event.preventDefault();
      closeDeck(true);
    } else if (!list.hidden) {
      event.preventDefault();
      closeList(true);
    }
  }, { capture: true, signal });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (!panel.hidden && !panel.contains(target) && !deckButton.contains(target)) closeDeck(false);
    if (!list.hidden && !list.contains(target) && !nameButton.contains(target)) closeList(false);
  }, { signal });
  // Tabbing out of an open Deck or list closes it.
  for (const [box, close] of [[panel, () => closeDeck(false)], [list, () => closeList(false)]] as const) {
    box.addEventListener('focusout', (event) => {
      const to = event.relatedTarget as Node | null;
      if (to && !box.contains(to) && to !== deckButton && to !== nameButton) close();
    }, { signal });
  }
  addEventListener('resize', () => {
    reportHeight();
    if (!panel.hidden) place();
  }, { signal });
  phone.addEventListener('change', layout, { signal });

  const root = document.documentElement;
  // How much of the screen's bottom the player takes, its gap to the edge included.
  const reportHeight = () => root.style.setProperty('--bar-height', `${Math.max(0, Math.round(innerHeight - element.getBoundingClientRect().top))}px`);
  const heightObserver = new ResizeObserver(reportHeight);
  heightObserver.observe(element);

  // The waveform's shapes, from each section's mix of the measured stems.
  state.shapes = sectionShapes(options.mixes);

  layout();
  setStop(0);
  setSound(options.sound);
  slider.value = String(Math.round(options.volume * 100));
  fillVolume();
  radios.forEach((r) => (r.checked = r.value === options.skin));
  reportHeight();

  return {
    element,
    slots: { jog, pads, disc: play },
    attachPads(p) {
      pads_ = p;
    },
    setStop,
    setRoad(value) {
      road = value;
    },
    setDisc,
    setVolume(v) {
      slider.value = String(Math.round(v * 100));
      fillVolume();
    },
    setSound,
    setSkin(skinId) {
      radios.forEach((r) => (r.checked = r.value === skinId));
    },
    setAccent(color) {
      if (state.accent === color) return;
      state.accent = color;
      element.style.setProperty('--pl-accent', color);
      // The page's other controls (the Stack faders) light in the same color.
      root.style.setProperty('--room-accent', color);
      dirty = true;
    },
    frame,
    destroy() {
      listeners.abort();
      heightObserver.disconnect();
      element.remove();
      root.style.removeProperty('--bar-height');
      root.style.removeProperty('--room-accent');
    },
  };
}
