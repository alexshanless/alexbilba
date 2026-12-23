export function createKnob(onVolume: (value: number) => void) {
  const element = document.createElement('div');
  element.className = 'stereo-knob';
  element.tabIndex = 0;
  element.setAttribute('role', 'slider');
  element.setAttribute('aria-label', 'Volume');
  element.setAttribute('aria-valuemin', '0');
  element.setAttribute('aria-valuemax', '100');

  let percent = 0;
  function setVolume(value: number) {
    percent = Math.max(0, Math.min(100, Math.round(value * 100)));
    element.setAttribute('aria-valuenow', String(percent));
    element.setAttribute('aria-valuetext', percent + '%');
    element.style.setProperty('--knob-angle', (percent * 2.7 - 135) + 'deg');
  }

  function request(value: number) {
    const next = Math.max(0, Math.min(100, Math.round(value)));
    if (next !== percent) onVolume(next / 100);
  }

  element.onkeydown = event => {
    const steps: Record<string, number> = {
      ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1,
      PageUp: 10, PageDown: -10, Home: -100, End: 100,
    };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    request(percent + steps[event.key]);
  };

  let drag: { id: number; y: number; start: number } | null = null;
  element.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    element.focus({ preventScroll: true });
    element.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, y: event.clientY, start: percent };
  };
  element.onpointermove = event => {
    if (drag?.id === event.pointerId) request(drag.start + (drag.y - event.clientY) / 1.5);
  };
  element.onlostpointercapture = () => { drag = null; };
  element.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    request(percent - Math.sign(event.deltaY));
  }, { passive: false });

  return { element, setVolume };
}
