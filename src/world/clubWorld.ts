import { Fog, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer, Color } from 'three';
import type { Pulse } from '../pulse/pulse';
import { createClub } from './club';
import { createAdaptiveDpr } from './quality';
import { COBALT } from './skin';
import { SHOCK_PER_SECOND, type World, type WorldParams, type WorldStats } from './types';

// Club-only mode: every section is a camera position inside the club, and a
// short camera move takes the place of the road between them.

const BASE_FOV = 52;
/** How high the camera lifts at the middle of a move, world units. */
/** Phones: top camera speed, stops per second. Keeps small areas at 3 flashes a second or fewer. */
const PHONE_SPEED = 0.6;
const LIFT = 0.7;

export function createClubWorld(canvas: HTMLCanvasElement, stopLabels: string[], initial: WorldParams): World {
  let skin = COBALT;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(new Color(skin.ink));
  let width = 1;
  let height = 1;
  const adaptive = createAdaptiveDpr(renderer, () => renderer.setSize(width, height, false));

  const scene = new Scene();
  // Light haze: distant parts of the room sink into the dark.
  scene.fog = new Fog(new Color(skin.ink), 26, 70);
  const club = createClub(skin);
  scene.add(club.group);
  let lastShock = -Infinity;
  let clock = 0;
  let views = club.views;
  const last = Math.min(stopLabels.length, views.length) - 1;

  const camera = new PerspectiveCamera(BASE_FOV, 1, 0.1, 200);
  let params = { ...initial };
  const subject = { x: 0.7, y: 0.6 };
  let position = 0;
  let target = 0;
  let speed = 0;
  let instant = true;
  let reduced = false;
  let compact = false;
  let fps = 60;
  const p = new Vector3();
  const look = new Vector3();
  const anchor = new Vector3();

  function baseFov() {
    const aspect = width / height;
    if (aspect >= 0.75) return BASE_FOV;
    const k = Math.min(1.7, Math.sqrt(0.75 / aspect));
    return (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * k) * 180) / Math.PI;
  }

  function render(pulse: Pulse, dt: number) {
    // The world's own clock: the shockwave limit holds in stepped lab runs too.
    clock += Math.max(0, dt);
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    adaptive.frame(dt);
    const before = position;
    if (instant || reduced || params.smoothing <= 0) position = target;
    else {
      let step = (target - position) * (1 - Math.exp(-dt / params.smoothing));
      // Phones: a small screen turns a fast pan into whole-screen flicker, so
      // the camera moves at most PHONE_SPEED stops a second.
      if (compact) step = Math.max(-PHONE_SPEED * dt, Math.min(PHONE_SPEED * dt, step));
      position += step;
    }
    instant = false;
    position = Math.min(last, Math.max(0, position));
    const raw = dt > 0 ? Math.abs(position - before) / dt : 0;
    speed += (raw - speed) * (dt > 0 ? 1 - Math.exp(-dt / 0.12) : 0);

    const i = Math.min(last - 1, Math.floor(position));
    const f = position - i;
    const e = f * f * f * (f * (f * 6 - 15) + 10);
    p.lerpVectors(views[i].position, views[i + 1].position, e);
    p.y += LIFT * Math.sin(Math.PI * f);
    look.lerpVectors(views[i].focus, views[i + 1].focus, e);
    club.group.updateMatrixWorld();

    camera.position.copy(p);
    camera.lookAt(look);
    camera.fov = baseFov();
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Shift the picture so the focus point lands where the page wants it.
    anchor.copy(look).project(camera);
    const sx = ((anchor.x + 1) / 2) * width;
    const sy = ((1 - anchor.y) / 2) * height;
    camera.setViewOffset(width, height, sx - subject.x * width, sy - subject.y * height, width, height);
    camera.updateProjectionMatrix();

    club.setSection(Math.round(position));
    club.update(pulse, dt);
    renderer.render(scene, camera);
  }

  function stats(): WorldStats {
    return {
      fps,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio(),
      position,
      speed,
      fov: camera.fov,
      scene: club.scene(),
    };
  }

  return {
    // Text in the top half, the LED wall below it.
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
    setSkin(next) {
      if (next === skin) return;
      skin = next;
      renderer.setClearColor(new Color(skin.ink));
      (scene.fog as Fog).color.set(skin.ink);
      club.setSkin(skin);
    },
    setShow(show) {
      club.setShow(show);
    },
    shockwave(strength) {
      if (clock - lastShock < 1 / SHOCK_PER_SECOND) return;
      lastShock = clock;
      club.shockwave(Math.min(1, Math.max(0, strength)));
    },
    setCompact(on) {
      compact = on;
      views = on ? club.phoneViews : club.views;
    },
    era: () => club.led.index,
    setReducedMotion(on) {
      reduced = on;
      instant = true;
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(adaptive.ratio);
      renderer.setSize(width, height, false);
    },
    render,
    stats,
    dispose() {
      club.dispose();
      renderer.dispose();
    },
    gl: () => renderer.getContext(),
    setAdaptive: (on) => adaptive.setEnabled(on),
    /** Lab only: the scene graph, for checks that hide parts one at a time. */
    debug: { scene, club },
  } as World;
}
