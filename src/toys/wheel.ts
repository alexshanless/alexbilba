import type { MountJogWheel, ScratchDeck } from './types';

export const mountJogWheel: MountJogWheel = (slot, deck) => {
  const element = document.createElement('div');
  element.className = 'toy-wheel';
  const wheel = document.createElement('button');
  wheel.type = 'button';
  wheel.className = 'toy-platter';
  wheel.setAttribute('aria-label', 'Jog wheel. Drag or use the left and right arrow keys to scratch.');
  wheel.textContent = 'Jog';
  const hint = document.createElement('span');
  hint.textContent = 'Turn sound on to scratch';
  element.append(wheel, hint);
  slot.append(element);

  // Until sound is on there is no deck: check twice a second (not every frame), and stop once it is there.
  let poll = 0;
  function refresh() {
    const disabled = !deck();
    if (wheel.getAttribute('aria-disabled') !== String(disabled)) {
      wheel.setAttribute('aria-disabled', String(disabled));
      hint.hidden = !disabled;
    }
    if (!disabled) clearInterval(poll);
  }
  refresh();
  poll = window.setInterval(refresh, 500);

  let held: ScratchDeck | null = null;
  let pointer: number | null = null;
  let angle = 0;
  let stamp = 0;
  let rotation = 0;
  let still: ReturnType<typeof setTimeout>;
  function bearing(e: PointerEvent) {
    const rect = wheel.getBoundingClientRect();
    return Math.atan2(e.clientY - rect.top - rect.height / 2, e.clientX - rect.left - rect.width / 2);
  }
  wheel.onpointerdown = e => {
    if (pointer !== null || e.button !== 0) return;
    held = deck();
    if (!held) return;
    pointer = e.pointerId;
    wheel.setPointerCapture(pointer);
    angle = bearing(e);
    stamp = e.timeStamp;
    held.grab();
  };
  wheel.onpointermove = e => {
    if (!held || e.pointerId !== pointer) return;
    const next = bearing(e);
    const elapsed = (e.timeStamp - stamp) / 1000;
    if (elapsed <= 0) return;
    const delta = Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
    // One full revolution moves one four-beat bar.
    held.setVelocity(delta * 2 / (Math.PI * elapsed));
    rotation += delta;
    wheel.style.setProperty('--platter-angle', rotation + 'rad');
    angle = next;
    stamp = e.timeStamp;
    clearTimeout(still);
    still = setTimeout(() => held?.setVelocity(0), 45);
  };
  function release() {
    clearTimeout(still);
    held?.release();
    held = null;
    if (pointer !== null && wheel.hasPointerCapture(pointer)) wheel.releasePointerCapture(pointer);
    pointer = null;
  }
  wheel.onpointerup = wheel.onpointercancel = wheel.onlostpointercapture = e => {
    if (e.pointerId === pointer) release();
  };
  wheel.onkeydown = e => {
    if (held || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const current = deck();
      if (!current) return;
      e.preventDefault();
      current.nudge(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  wheel.onclick = e => {
    if (e.detail === 0 && !held) deck()?.nudge(1);
  };
  return {
    element,
    destroy() {
      release();
      clearInterval(poll);
      element.remove();
    },
  };
};
