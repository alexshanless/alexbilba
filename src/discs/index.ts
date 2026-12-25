import { discCopy, moveCopy, visibleSlot } from './motion';
import type { MountDiscShelf } from './types';
import './discs.css';

/** The disc's slide out of its sleeve, then its flight to the player, ms. Under 1.5 s in all. */
const SLIDE_MS = 260;
const FLY_MS = 520;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export const mountDiscShelf: MountDiscShelf = (host, options) => {
  const { projects } = options;
  const element = el('div', 'crate-wrap');

  // ---- the four sleeves ----
  const crate = el('ul', 'crate');
  crate.setAttribute('aria-label', 'Client projects');
  const buttons = projects.map((project) => {
    const item = el('li', 'record');
    item.style.setProperty('--sleeve', project.brand.sleeve);
    item.style.setProperty('--sleeve-ink', project.brand.ink);
    const button = el('button', 'record-pick');
    button.type = 'button';
    button.dataset.project = project.id;
    button.setAttribute('aria-pressed', 'false');
    const art = el('span', 'record-art');
    art.setAttribute('aria-hidden', 'true');
    const disc = el('span', 'record-disc');
    // On the disc itself, so the copy that flies to the player keeps its label colors.
    disc.style.setProperty('--sleeve', project.brand.sleeve);
    disc.style.setProperty('--sleeve-ink', project.brand.ink);
    const sleeve = el('span', 'record-sleeve');
    const logo = new Image();
    logo.src = project.logo;
    logo.alt = '';
    logo.decoding = 'async';
    logo.loading = 'lazy';
    sleeve.append(logo);
    art.append(disc, sleeve);
    const name = el('span', 'record-name', project.name);
    button.append(art, name);
    if (project.year !== null) button.append(el('span', 'record-year', String(project.year)));
    item.append(button);
    crate.append(item);
    return button;
  });

  // ---- the picked record's details ----
  const details = el('div', 'record-details');
  details.hidden = true;
  const meta = el('p', 'record-meta');
  const title = el('h3', 'record-title');
  title.tabIndex = -1;
  const body = el('p', 'record-body');
  const tools = el('ul', 'record-tools');
  tools.setAttribute('aria-label', 'Tools');
  const actions = el('div', 'actions');
  const visit = el('a', 'btn', 'Visit site');
  visit.target = '_blank';
  visit.rel = 'noopener';
  const back = el('button', 'btn alt', 'Back to all projects');
  back.type = 'button';
  actions.append(visit, back);
  const nav = el('div', 'record-nav');
  const prev = el('button', 'record-step', 'Previous');
  prev.type = 'button';
  const count = el('span', 'record-count');
  const next = el('button', 'record-step', 'Next');
  next.type = 'button';
  nav.append(prev, count, next);
  details.append(meta, title, body, tools, actions, nav);
  element.append(crate, details);
  host.append(element);

  // ---- the eject control, in the player ----
  const tray = el('div', 'disc-tray');
  const ejectButton = el('button', '', 'Eject');
  ejectButton.type = 'button';
  ejectButton.hidden = true;
  tray.append(ejectButton);
  options.slot.append(tray);

  let loaded: number | null = null;
  let copy: HTMLElement | null = null;
  const listeners = new AbortController();
  const { signal } = listeners;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clearCopy() {
    copy?.getAnimations().forEach((animation) => animation.cancel());
    copy?.remove();
    copy = null;
  }

  function fill(index: number) {
    const project = projects[index];
    meta.textContent = [project.year, project.industry].filter((part) => part !== null).join(' · ');
    title.textContent = project.name;
    body.textContent = project.body ?? '';
    body.hidden = !project.body;
    tools.replaceChildren(...project.tools.map((tool) => el('li', '', tool)));
    tools.hidden = !project.tools.length;
    visit.href = project.link;
    visit.setAttribute('aria-label', `Visit the ${project.name} site (opens in a new tab)`);
    count.textContent = `${index + 1} / ${projects.length}`;
    prev.setAttribute('aria-label', `Previous project: ${projects[(index + projects.length - 1) % projects.length].name}`);
    next.setAttribute('aria-label', `Next project: ${projects[(index + 1) % projects.length].name}`);
  }

  /** The details in place of the sleeves, or the sleeves back. */
  function view(showDetails: boolean, focus: boolean) {
    crate.hidden = showDetails;
    details.hidden = !showDetails;
    if (!focus) return;
    if (showDetails) title.focus({ preventScroll: true });
    else if (loaded !== null) buttons[loaded].focus({ preventScroll: true });
    else buttons[0].focus({ preventScroll: true });
  }

  /** The disc slides out of its sleeve, then flies to the player. */
  function fly(index: number) {
    clearCopy();
    const face = buttons[index].querySelector<HTMLElement>('.record-disc');
    const target = visibleSlot(options.slot);
    if (!face || !target || still() || !face.getBoundingClientRect().width) return;
    copy = discCopy(face);
    const rect = face.getBoundingClientRect();
    const x = target.x + target.width / 2 - rect.left - rect.width / 2;
    const y = target.y + target.height / 2 - rect.top - rect.height / 2;
    const out = `translate(${rect.width * 0.45}px, 0)`;
    if (!copy.animate) return clearCopy();
    const slide = copy.animate([{ transform: 'none' }, { transform: out }], { duration: SLIDE_MS, easing: 'ease-out', fill: 'forwards' });
    const own = copy;
    slide.onfinish = () => {
      if (copy !== own) return;
      own.style.transform = out;
      moveCopy(own, `translate(${x}px, ${y}px) scale(${20 / rect.width}) rotate(200deg)`, FLY_MS);
      copy = null;
    };
  }

  function load(id: string, fromPage = true) {
    const index = projects.findIndex((project) => project.id === id);
    if (index < 0) return;
    const changed = index !== loaded;
    if (changed) fly(index);
    if (loaded !== null) buttons[loaded].setAttribute('aria-pressed', 'false');
    loaded = index;
    buttons[index].setAttribute('aria-pressed', 'true');
    element.dataset.loaded = projects[index].id;
    ejectButton.setAttribute('aria-label', `Eject ${projects[index].name}`);
    ejectButton.hidden = false;
    fill(index);
    view(true, !fromPage);
  }

  function eject(focus = false) {
    if (loaded === null) return;
    clearCopy();
    buttons[loaded].setAttribute('aria-pressed', 'false');
    const was = loaded;
    loaded = null;
    delete element.dataset.loaded;
    ejectButton.hidden = true;
    view(false, false);
    if (focus) buttons[was].focus({ preventScroll: true });
  }

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (loaded === index) {
        // The loaded record: its details again.
        view(true, true);
        return;
      }
      load(projects[index].id, false);
      options.onChange(projects[index].id);
    }, { signal });
  });
  back.addEventListener('click', () => view(false, true), { signal });
  const step = (by: number) => {
    const index = ((loaded ?? 0) + by + projects.length) % projects.length;
    load(projects[index].id, false);
    options.onChange(projects[index].id);
  };
  prev.addEventListener('click', () => step(-1), { signal });
  next.addEventListener('click', () => step(1), { signal });
  ejectButton.addEventListener('click', () => {
    eject(true);
    options.onChange(null);
  }, { signal });

  return {
    element,
    get loaded() {
      return loaded === null ? null : projects[loaded].id;
    },
    load: (id) => load(id, true),
    eject: () => eject(false),
    destroy() {
      listeners.abort();
      clearCopy();
      tray.remove();
      element.remove();
    },
  };
};
