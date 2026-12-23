import type { Pulse } from '../pulse/pulse';
import { COLS, LedScreen, ROWS } from './club/led';
import { COBALT, type Skin } from './skin';
import type { ShowState, World, WorldParams, WorldStats } from './types';

// No WebGL: the club's LED wall on a 2D canvas, the prototype's dot-matrix
// scenes. Same scenes, same beat landing and phosphor fade, so the same flash
// limits hold. It sits where the room's focus would, beside or below the text.

/** Share of the canvas width the wall may take: beside the text on desktop, full width on phones. */
const WIDE_SHARE = 0.5;
const PHONE_SHARE = 0.94;

export function createLedWorld(canvas: HTMLCanvasElement, stopLabels: string[], initial: WorldParams): World {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  const g = context;
  const led = new LedScreen();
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
  let compact = false;
  let fps = 60;
  const subject = { x: 0.7, y: 0.6 };

  function render(pulse: Pulse, dt: number) {
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    if (instant || reduced || params.smoothing <= 0) position = target;
    else position += (target - position) * (1 - Math.exp(-dt / params.smoothing));
    instant = false;
    position = Math.min(last, Math.max(0, position));
    led.setSection(Math.round(position));
    led.update(pulse, dt, dt <= 0);

    const share = compact ? PHONE_SHARE : WIDE_SHARE;
    const cell = Math.max(2, Math.floor(Math.min((width * share) / COLS, (height * 0.6) / ROWS)));
    const w = cell * COLS;
    const h = cell * ROWS;
    const x0 = Math.round(Math.min(width - w - cell, Math.max(cell, subject.x * width - w / 2)));
    const y0 = Math.round(Math.min(height - h - cell, Math.max(cell, subject.y * height - h / 2)));
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = skin.background;
    g.fillRect(0, 0, width, height);
    g.fillStyle = skin.ink;
    g.fillRect(x0 - cell, y0 - cell, w + cell * 2, h + cell * 2);
    const dot = Math.max(1, cell - 1);
    // Three passes, one fill color each: off, lit (two levels) and peak.
    const passes: [string, (v: number, p: number) => boolean][] = [
      [skin.dim, (v) => v < 90],
      [skin.lit, (v, p) => v >= 90 && p < 128],
      [skin.peak, (v, p) => v >= 90 && p >= 128],
    ];
    for (const [color, test] of passes) {
      g.fillStyle = color;
      for (let i = 0; i < COLS * ROWS; i++) {
        const v = led.data[i * 2];
        if (!test(v, led.data[i * 2 + 1])) continue;
        g.globalAlpha = v < 90 ? 0.5 : 0.55 + (0.45 * v) / 255;
        g.fillRect(x0 + (i % COLS) * cell, y0 + Math.floor(i / COLS) * cell, dot, dot);
      }
    }
    g.globalAlpha = 1;
  }

  const stats = (): WorldStats => ({
    fps,
    calls: 0,
    triangles: 0,
    pixelRatio: ratio,
    position,
    speed: 0,
    fov: 0,
    scene: `2d:${led.scene === 'show' ? `show:${led.showing}` : led.scene}`,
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
    setCarScreen(x, y) {
      subject.x = x;
      subject.y = y;
    },
    setCompact(on) {
      compact = on;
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
    },
    render,
    stats,
    setSkin(next) {
      skin = next;
    },
    // Pads still sound; the flat wall has no crowd to send a wave through.
    shockwave() {},
    setShow(show: ShowState) {
      led.setShow(show);
    },
    dispose() {},
    gl() {
      throw new Error('The 2D fallback has no WebGL context');
    },
    setAdaptive() {},
  };
}
