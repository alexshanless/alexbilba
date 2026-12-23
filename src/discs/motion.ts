export function visibleSlot(slot: HTMLElement) {
  const rect = slot.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const right = Math.min(document.documentElement.clientWidth, rect.right);
  const top = Math.max(0, rect.top);
  const bottom = Math.min(document.documentElement.clientHeight, rect.bottom);
  if (right <= left || bottom <= top) return null;
  if (slot.checkVisibility && !slot.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return slot.contains(hit) ? rect : null;
}

export function discCopy(face: HTMLElement) {
  const rect = face.getBoundingClientRect();
  const copy = face.cloneNode(true) as HTMLElement;
  copy.classList.add('disc-copy');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px',
  });
  document.body.append(copy);
  return copy;
}

export function moveCopy(copy: HTMLElement, transform: string, duration: number) {
  if (!copy.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    copy.remove();
    return;
  }
  const motion = copy.animate([{ transform: copy.style.transform || 'none' }, { transform }], {
    duration, easing: 'ease-out', fill: 'forwards',
  });
  motion.onfinish = motion.oncancel = () => copy.remove();
}
