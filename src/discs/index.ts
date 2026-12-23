import { discCopy, moveCopy, visibleSlot } from './motion';
import type { MountDiscShelf } from './types';
import './discs.css';

export const mountDiscShelf: MountDiscShelf = (host, options) => {
  const element = document.createElement('div');
  element.className = 'disc-shelf';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Project discs');
  const tray = document.createElement('div');
  tray.className = 'disc-tray';
  const ejectButton = document.createElement('button');
  ejectButton.type = 'button';
  ejectButton.textContent = 'Eject';
  ejectButton.hidden = true;
  tray.append(ejectButton);
  options.slot.append(tray);
  host.append(element);

  let loaded: string | null = null;
  let copy: HTMLElement | null = null;
  let drag: { button: HTMLButtonElement; pointer: number; x: number; y: number; moved: boolean } | null = null;
  let suppressClick: HTMLButtonElement | null = null;
  const buttons = new Map<string, HTMLButtonElement>();
  const listeners = new AbortController();
  const { signal } = listeners;

  function clearCopy() {
    copy?.getAnimations().forEach(animation => animation.cancel());
    copy?.remove();
    copy = null;
  }

  function release() {
    if (drag?.button.hasPointerCapture(drag.pointer)) drag.button.releasePointerCapture(drag.pointer);
    drag = null;
  }

  function load(id: string) {
    const button = buttons.get(id);
    if (!button || id === loaded) return;
    release();
    // A disc dropped on the slot flies on from where it was let go.
    const dragged = copy;
    copy = null;
    dragged?.getAnimations().forEach(animation => animation.cancel());
    const face = button.firstElementChild as HTMLElement;
    const target = visibleSlot(options.slot);
    if (target && !matchMedia('(prefers-reduced-motion: reduce)').matches && face.getBoundingClientRect().width) {
      copy = dragged ?? discCopy(face);
      // The copy's left/top/size are the shelf position; transforms are relative to it.
      const left = parseFloat(copy.style.left);
      const top = parseFloat(copy.style.top);
      const width = parseFloat(copy.style.width);
      const height = parseFloat(copy.style.height);
      const x = target.x + target.width / 2 - left - width / 2;
      const y = target.y + target.height / 2 - top - height / 2;
      moveCopy(copy, 'translate(' + x + 'px, ' + y + 'px) scale(' + 20 / width + ')', 450);
    } else dragged?.remove();
    if (loaded !== null) buttons.get(loaded)?.setAttribute('aria-pressed', 'false');
    loaded = id;
    button.setAttribute('aria-pressed', 'true');
    ejectButton.setAttribute('aria-label', 'Eject ' + face.textContent);
    ejectButton.hidden = false;
  }

  function eject() {
    if (loaded === null) return;
    release();
    clearCopy();
    const button = buttons.get(loaded);
    button?.setAttribute('aria-pressed', 'false');
    loaded = null;
    ejectButton.hidden = true;
    button?.focus({ preventScroll: true });
  }

  ejectButton.addEventListener('click', () => {
    eject();
    options.onChange(null);
  }, { signal });

  for (const project of options.projects) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Load ' + project.name + ', ' + project.year);
    button.setAttribute('aria-pressed', 'false');
    const face = document.createElement('span');
    face.className = 'disc-face';
    const label = document.createElement('span');
    label.textContent = project.name;
    face.append(label);
    button.append(face);
    element.append(button);
    buttons.set(project.id, button);

    // A toggle: pressing the loaded disc ejects it, as its pressed state says.
    function select() {
      if (loaded === project.id) {
        eject();
        options.onChange(null);
        return;
      }
      load(project.id);
      options.onChange(project.id);
    }
    button.addEventListener('click', event => {
      // A captured pointer can generate a click even after an unsuccessful drop.
      if (event.detail === 0 || suppressClick !== button) select();
      suppressClick = null;
    }, { signal });
    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      suppressClick = null;
      if (loaded === project.id) return;
      clearCopy();
      drag = { button, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      button.setPointerCapture(event.pointerId);
    }, { signal });

    function track(event: PointerEvent) {
      if (!drag || drag.button !== button || drag.pointer !== event.pointerId) return false;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 8) return false;
      drag.moved = true;
      suppressClick = button;
      copy ??= discCopy(face);
      copy.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      return true;
    }
    button.addEventListener('pointermove', track, { signal });
    button.addEventListener('pointerup', event => {
      if (drag?.pointer !== event.pointerId || drag.button !== button) return;
      const moved = track(event);
      release();
      if (!moved) return;
      const rect = visibleSlot(options.slot);
      if (rect) {
        const dx = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right);
        const dy = Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom);
        if (Math.hypot(dx, dy) <= 40) {
          select();
          return;
        }
      }
      if (copy) moveCopy(copy, 'none', 220);
    }, { signal });
    const cancel = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId || drag.button !== button) return;
      release();
      clearCopy();
    };
    button.addEventListener('pointercancel', cancel, { signal });
    button.addEventListener('lostpointercapture', cancel, { signal });
  }

  return {
    element, get loaded() { return loaded; }, load, eject,
    destroy() {
      listeners.abort();
      release();
      clearCopy();
      buttons.clear();
      tray.remove();
      element.remove();
    },
  };
};
