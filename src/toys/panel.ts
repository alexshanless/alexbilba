import { PAD_NAMES, PAD_KEYS, type MountPadPanel } from './types';

export const mountPadPanel: MountPadPanel = (slot, kit) => {
  const element = document.createElement('div');
  element.className = 'toy-panel';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Pads';
  toggle.setAttribute('aria-expanded', 'false');
  const grid = document.createElement('div');
  grid.className = 'toy-pad-grid';
  grid.hidden = true;
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  const buttons = PAD_NAMES.map((name, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    const key = document.createElement('kbd');
    key.textContent = PAD_KEYS[i].toUpperCase();
    button.append(name + ' ', key);
    button.onclick = () => hit(i);
    grid.append(button);
    return button;
  });
  function hit(i: number) {
    const current = kit();
    if (!current) return;
    current.hit(i);
    buttons[i].classList.add('pressed');
    clearTimeout(timers.get(i));
    timers.set(i, setTimeout(() => buttons[i].classList.remove('pressed'), 90));
  }
  function keydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      toggle.focus();
      return;
    }
    if (e.composedPath().some(el => el instanceof HTMLElement &&
      (el.isContentEditable || el.matches('input, textarea, select, [role="textbox"]')))) return;
    const i = PAD_KEYS.findIndex(key => key === e.key.toLowerCase());
    if (i < 0) return;
    e.preventDefault();
    if (!e.repeat) hit(i);
  }
  function open() {
    grid.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', keydown);
  }
  function close() {
    grid.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', keydown);
  }
  toggle.onclick = () => grid.hidden ? open() : close();
  element.append(toggle, grid);
  slot.append(element);
  return {
    element, get isOpen() { return !grid.hidden; }, open, close,
    destroy() {
      close();
      for (const timer of timers.values()) clearTimeout(timer);
      element.remove();
    },
  };
};
