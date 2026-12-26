import type { Pulse } from '../pulse/pulse';
import { LED_ASPECT, LedScreen } from './club/led';
import { COBALT, type Skin } from './skin';
import type { ShowState, StackLights, World, WorldParams, WorldStats } from './types';

// No WebGL: the club's LED wall eras on a 2D canvas, filling the part of the
// page no text, wash or bar covers. Same eras, same beat landing and mosaic,
// so the same flash limits hold.

/** Gap between the picture and the free area's edges, CSS px. */
const MARGIN = 12;
/** Most picture pixels drawn per frame: keeps big screens smooth. */
const MAX_PIXELS = 1_200_000;

export function createLedWorld(canvas: HTMLCanvasElement, stopLabels: string[], initial: WorldParams): World {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  const g = context;
  const led = new LedScreen(64, 64);
  const last = Math.max(0, stopLabels.length - 1);
  let skin: Skin = COBALT;
  let params = { ...initial };
  let width = 1;
  let height = 1;
  let ratio = 1;
  let position = 0;
  let target = 0;
  let instant = true;
  let reduced = false;
  let fps = 60;
  // The free area, CSS px. Until the page reports one, the right part (desktop) or bottom half.
  let area: [number, number, number, number] | null = null;
  const box = { x: 0, y: 0, w: 1, h: 1 };

  function layout() {
    const [left, top, right, bottom] = area ?? (width >= 900 ? [width * 0.62, 0, width, height] : [0, height * 0.5, width, height]);
    box.x = Math.round(left + MARGIN);
    box.y = Math.round(top + MARGIN);
    box.w = Math.max(16, Math.round(right - left - MARGIN * 2));
    box.h = Math.max(16, Math.round(bottom - top - MARGIN * 2));
    // Draw at device pixels, unless that is a lot of pixels.
    const scale = Math.min(ratio, Math.sqrt(MAX_PIXELS / (box.w * box.h)));
    led.resize(box.w * scale, box.h * scale);
  }

  function render(pulse: Pulse, dt: number) {
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    if (instant || reduced || params.smoothing <= 0) position = target;
    else position += (target - position) * (1 - Math.exp(-dt / params.smoothing));
    instant = false;
    position = Math.min(last, Math.max(0, position));
    led.setSection(Math.round(position));
    // Paused: the picture slows to a stop with the music, then holds a still frame.
    led.update(pulse, dt <= 0 ? dt : dt * (1 - pulse.rest), dt <= 0, pulse.rest);
    led.exits.length = 0;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = skin.background;
    g.fillRect(0, 0, width, height);
    g.drawImage(led.canvas, box.x, box.y, box.w, box.h);
  }

  const stats = (): WorldStats => ({
    fps,
    calls: 0,
    triangles: 0,
    pixelRatio: ratio,
    position,
    speed: 0,
    fov: 0,
    scene: `2d:${led.era}`,
  });

  return {
    phoneTextBand: 0.5,
    setTarget(road, jump = false) {
      target = road;
      if (jump) instant = true;
    },
    setParams(next) {
      params = { ...next };
    },
    setCarScreen() {},
    setCompact() {},
    setFreeArea(left, top, right, bottom) {
      const next = [left, top, right, bottom].map(Math.round) as [number, number, number, number];
      if (area && next.every((v, i) => v === area![i])) return;
      area = next;
      layout();
    },
    era: () => led.index,
    screenQuad() {
      // The wall's shape, centred in the picture box.
      const w = Math.min(box.w, box.h * LED_ASPECT);
      const h = w / LED_ASPECT;
      const x = box.x + (box.w - w) / 2;
      const y = box.y + (box.h - h) / 2;
      return [x, y, x + w, y, x + w, y + h, x, y + h];
    },
    setReducedMotion(on) {
      reduced = on;
      instant = true;
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      layout();
    },
    render,
    stats,
    setSkin(next) {
      skin = next;
      led.setSkin(next);
    },
    // Pads still sound; the flat wall has no crowd to send a wave through.
    shockwave() {},
    setShow(show: ShowState) {
      led.setShow(show);
    },
    setStack(stack: StackLights) {
      led.setStack(stack);
    },
    dispose() {},
    gl() {
      throw new Error('The 2D fallback has no WebGL context');
    },
    setAdaptive() {},
  };
}
