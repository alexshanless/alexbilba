import {
  AgXToneMapping, CatmullRomCurve3, Color, HalfFloatType, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector2,
  Vector3, WebGLRenderTarget, WebGLRenderer, type LineSegments, type Material, type Mesh, type Object3D, type Points, type ShaderMaterial, type Texture,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Pulse } from '../pulse/pulse';
import type { createClub as CreateClub } from './club';
import { isPhoneDevice } from './club/assets';
import { createHall, FLIP_SECONDS, hallCamera } from './hall';
import { createAdaptiveDpr } from './quality';
import { COBALT } from './skin';
import { SHOCK_PER_SECOND, type Entrance, type ScreenRect, type World, type WorldParams, type WorldStats } from './types';

// Club-only mode: every section is a camera position inside the club, and a
// short camera move takes the place of the road between them.
//
// With the entrance, the hallway loads first and draws alone; the club's code
// and assets load when openClub() is called (the light switch), so the page's
// first download is the hallway only.

type Club = ReturnType<typeof CreateClub>;

const BASE_FOV = 52;
/** How high the camera lifts at the middle of a move, world units. */
/** Phones: top camera speed, stops per second. Keeps small areas at 3 flashes a second or fewer. */
const PHONE_SPEED = 0.6;
const LIFT = 0.7;
/** Seconds from the party door's handle to the first section's view. */
const WALK_SECONDS = 4.2;
/** Seconds from the simple door's handle to its light filling the screen. */
const LEAVE_SECONDS = 1.35;

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createClubWorld(canvas: HTMLCanvasElement, stopLabels: string[], initial: WorldParams, options: { entrance?: boolean } = {}): World {
  let skin = COBALT;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  // Near black: the room is lit by its lights, not by a background color.
  renderer.setClearColor(new Color(0x010103));
  let width = 1;
  let height = 1;
  const scene = new Scene();
  // Desktop: bloom on the bright parts only (the wall, lenses, beam cores). Phones skip it.
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  /** The club's bloom threshold, and the hallway's: in the hallway only the lit sign, porthole and the
   * light under the party door get past it, never the switch, its lamp or a wall in the flashlight. */
  const BLOOM_CLUB = 0.82;
  const BLOOM_HALL = 4;
  function sizeAll() {
    renderer.setSize(width, height, false);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(width, height);
  }
  // Development only: ?dpr=2&samples=4 renders as before, for side-by-side checks.
  const lab = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
  const adaptive = createAdaptiveDpr(renderer, sizeAll, lab?.has('dpr') ? Number(lab.get('dpr')) : undefined);
  /** Antialiasing samples for the desktop composer: 2 renders the same as 4 here (checked side by side).
   * The glow needs no change: UnrealBloomPass already works at half the canvas size. */
  const SAMPLES = lab?.has('samples') ? Number(lab.get('samples')) : 2;
  let club: Club | null = null;
  let clubLoad: Promise<void> | null = null;
  let pendingShow: Parameters<Club['setShow']>[0] | null = null;
  let lastShock = -Infinity;
  let clock = 0;
  let views: Club['views'] = [];
  let last = 0;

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
  /** Where the page has no text: the LED wall is kept inside it. Desktop uses its left edge, phones its top. */
  const free = { left: 0, top: 0, right: 0, bottom: 0 };

  // ---- the way in: the hallway, then a walk through the party door (or out through the simple one) ----
  const hall = options.entrance ? createHall() : null;
  let phase: 'hall' | 'walk' | 'leave' | 'done' = hall ? 'hall' : 'done';
  let walkTime = 0;
  let walkDone: (() => void) | null = null;
  let leaveDark = false;
  const start = hallCamera(isPhoneDevice());
  const intro = () => views[0];
  let walkPath: CatmullRomCurve3 | null = null;
  let lookPath: CatmullRomCurve3 | null = null;

  /** Loads the club's code and assets, compiles its shaders off the frame, then puts it in the scene. */
  function openClub() {
    return (clubLoad ??= import('./club').then(async ({ createClub }) => {
      const next = createClub(skin);
      await next.ready;
      if (pendingShow) next.setShow(pendingShow);
      // Compile every program the scene will need with the club's lights in it, then take the club
      // out again until that is done, so the hallway never stalls on a shader compile.
      scene.add(next.group);
      const compiled = renderer.compileAsync(scene, camera).catch(() => undefined);
      scene.remove(next.group);
      await compiled;
      // The first frame that draws a mesh also uploads its buffers and textures (about 90 ms for the
      // whole club). The club is behind the closed wall, so add it hidden and show one mesh a frame:
      // the uploads spread out and the hallway keeps its frame rate. Culling is off meanwhile, so each
      // mesh draws (and uploads) on its frame.
      const parts: Object3D[] = [];
      next.group.traverse((o) => {
        if ((o as Mesh).isMesh || (o as Points).isPoints || (o as LineSegments).isLineSegments) parts.push(o);
      });
      const kept = parts.map((o) => [o.visible, o.frustumCulled] as const);
      for (const o of parts) {
        o.visible = false;
        o.frustumCulled = false;
      }
      // Textures first, one a frame (the lightmap alone is tens of ms), then the meshes.
      const textures = new Set<Texture>();
      const collect = (value: unknown) => {
        if ((value as Texture)?.isTexture) textures.add(value as Texture);
      };
      for (const o of parts) {
        for (const material of ([] as Material[]).concat((o as Mesh).material ?? [])) {
          Object.values(material).forEach(collect);
          Object.values((material as ShaderMaterial).uniforms ?? {}).forEach((u) => collect(u.value));
        }
      }
      for (const texture of textures) {
        renderer.initTexture(texture);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      scene.add(next.group);
      for (let i = 0; i < parts.length; i++) {
        parts[i].visible = kept[i][0];
        if (kept[i][0]) await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
      parts.forEach((o, i) => (o.frustumCulled = kept[i][1]));
      club = next;
      views = compact ? next.phoneViews : next.views;
      last = Math.min(stopLabels.length, views.length) - 1;
    }));
  }
  if (!hall) void openClub();

  // Through the door, into the dark at the back of the room, then round to the first view.
  function planWalk() {
    if (!club) return;
    const door = club.door;
    walkPath = new CatmullRomCurve3([
      start.position.clone(),
      new Vector3(door.x - 0.5, 1.64, 3.4),
      new Vector3(door.x, 1.66, 0.9),
      new Vector3(door.x - 0.1, 1.75, -1.4),
      new Vector3((door.x + intro().position.x) / 2, (1.8 + intro().position.y) / 2, (intro().position.z - 1.4) / 2 - 0.3),
      intro().position.clone(),
    ], false, 'centripetal');
    lookPath = new CatmullRomCurve3([
      start.focus.clone(),
      new Vector3(door.x, 1.5, -2),
      new Vector3(door.x, 1.9, -12),
      new Vector3(0.5, 4.5, -40),
      intro().focus.clone(),
    ], false, 'centripetal');
  }
  // Out through the simple door: up to it, through it, into its light.
  function planLeave() {
    if (!hall) return;
    const [a, b] = hall.doors.simple;
    const x = (a.x + b.x) / 2;
    walkPath = new CatmullRomCurve3([
      start.position.clone(),
      new Vector3(start.position.x * 0.4 + x * 0.6, 1.56, 2.3),
      new Vector3(x, 1.5, 0.8),
      new Vector3(x, 1.46, -0.7),
    ], false, 'centripetal');
    lookPath = new CatmullRomCurve3([
      start.focus.clone(),
      new Vector3(x, 1.32, 0),
      new Vector3(x, 1.3, -2.2),
    ], false, 'centripetal');
  }
  if (hall) {
    scene.add(hall.group);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    // Drawn only when the flashlight or a door moves (hall.update says so).
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  const walkAt = new Vector3();
  const walkLook = new Vector3();
  /** Lab only: shifts the camera in the hallway, for checks with a moving camera. */
  const hallNudge = new Vector3();
  const corner = new Vector3();
  /** The LED wall's corners on screen after the last frame, for the page's site screen. */
  let wallQuad: number[] | null = null;
  function projectWall([a, b]: Vector3[]): number[] | null {
    const out: number[] = [];
    // Top left, top right, bottom right, bottom left.
    for (const [x, y] of [[a.x, b.y], [b.x, b.y], [b.x, a.y], [a.x, a.y]]) {
      corner.set(x, y, a.z).project(camera);
      if (corner.z <= -1 || corner.z >= 1) return null;
      out.push(((corner.x + 1) / 2) * width, ((1 - corner.y) / 2) * height);
    }
    return out;
  }
  function screenRect(points: Vector3[]): ScreenRect {
    // The door's plane: its four corners from two opposite ones.
    const [a, b] = points;
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const [x, y] of [[a.x, a.y], [b.x, a.y], [a.x, b.y], [b.x, b.y]]) {
      corner.set(x, y, a.z).project(camera);
      const px = ((corner.x + 1) / 2) * width;
      const py = ((1 - corner.y) / 2) * height;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    return { left, top, width: right - left, height: bottom - top };
  }
  const entrance: Entrance | undefined = hall ? {
    ready: hall.ready,
    get active() {
      return phase !== 'done';
    },
    openClub,
    flip: (instant = false) => hall.flip(instant || reduced),
    flipSeconds: FLIP_SECONDS,
    aim(x, y) {
      hall.aim(x / Math.max(1, width), y / Math.max(1, height));
    },
    doors: () => ({ party: screenRect(hall.doors.party), simple: screenRect(hall.doors.simple), light: screenRect(hall.switchCorners) }),
    walk() {
      if (phase !== 'hall' || !club) return Promise.resolve();
      planWalk();
      phase = 'walk';
      walkTime = reduced ? WALK_SECONDS : 0;
      return new Promise<void>((resolve) => {
        walkDone = resolve;
      });
    },
    leave(dark) {
      if (phase !== 'hall') return Promise.resolve();
      planLeave();
      phase = 'leave';
      leaveDark = dark;
      walkTime = reduced ? LEAVE_SECONDS : 0;
      return new Promise<void>((resolve) => {
        walkDone = resolve;
      });
    },
    progress: () => (phase === 'hall' ? 0 : phase === 'walk' ? Math.min(1, walkTime / WALK_SECONDS) : phase === 'leave' ? Math.min(1, walkTime / LEAVE_SECONDS) : 1),
  } : undefined;

  /** Before the club is in: the hallway alone, from where you stand, or on the way out through the simple door. */
  function renderHall(pulse: Pulse, dt: number) {
    camera.fov = baseFov();
    camera.aspect = width / height;
    camera.clearViewOffset();
    let t = 0;
    if (phase === 'leave') {
      walkTime += Math.max(0, dt);
      t = Math.min(1, walkTime / LEAVE_SECONDS);
    }
    const k = ease(0.12, 1, t);
    if (phase === 'leave' && walkPath && lookPath && !reduced) {
      walkPath.getPoint(k, walkAt);
      lookPath.getPoint(Math.min(1, k * 1.1), walkLook);
    } else {
      walkAt.copy(start.position);
      walkLook.copy(start.focus);
    }
    camera.position.copy(walkAt).add(hallNudge);
    camera.lookAt(walkLook);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (hall) {
      if (phase === 'leave') hall.setCalm(reduced ? 1 : ease(0.06, 0.5, t), ease(0, 0.12, t), leaveDark);
      if (hall.update(camera, reduced ? 0 : dt, pulse.kick, 0, phase === 'leave' ? 1 - ease(0.25, 0.7, t) : 1)) renderer.shadowMap.needsUpdate = true;
    }
    if (phase === 'leave' && t >= 1) {
      walkDone?.();
      walkDone = null;
    }
    if (bloom) bloom.threshold = BLOOM_HALL;
    if (composer && !compact) composer.render(dt);
    else renderer.render(scene, camera);
  }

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
    if (!club || phase === 'leave') return renderHall(pulse, dt);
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
    club!.group.updateMatrixWorld();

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
    let offX = sx - subject.x * width;
    let offY = sy - subject.y * height;

    /** 0 while the hallway owns the camera, 1 once the first view has it. */
    let handOver = 1;
    if (bloom) bloom.threshold = BLOOM_CLUB;
    if (hall && phase !== 'done') {
      // The hallway owns the camera; at the end of the walk it hands over to the first view, framing included.
      let t = 0;
      if (phase === 'walk') {
        walkTime += Math.max(0, dt);
        t = Math.min(1, walkTime / WALK_SECONDS);
      }
      const k = t * t * (3 - 2 * t);
      if (phase === 'walk' && walkPath && lookPath) {
        walkPath.getPoint(k, walkAt);
        lookPath.getPoint(Math.min(1, k * 1.05), walkLook);
      } else {
        walkAt.copy(start.position);
        walkLook.copy(start.focus);
      }
      const hand = ease(0.7, 1, t);
      handOver = hand;
      // Through the door, the club's bloom comes up as the hallway falls behind.
      if (bloom) bloom.threshold = BLOOM_HALL + (BLOOM_CLUB - BLOOM_HALL) * ease(0.3, 0.6, t);
      walkAt.lerp(p, hand);
      walkLook.lerp(look, hand);
      camera.clearViewOffset();
      camera.position.copy(walkAt).add(hallNudge);
      camera.lookAt(walkLook);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      offX *= hand;
      offY *= hand;
      // Steps: a small bob while walking.
      if (phase === 'walk' && !reduced) camera.position.y += 0.025 * Math.sin(walkTime * Math.PI * 3.6) * (1 - hand);
      if (hall.update(camera, reduced ? 0 : dt, pulse.kick, ease(0.06, 0.34, t), 1 - ease(0.4, 0.62, t))) renderer.shadowMap.needsUpdate = true;
      if (t >= 1) {
        phase = 'done';
        // The hallway is behind us for good: out of the scene and off the GPU.
        scene.remove(hall.group);
        hall.dispose();
        renderer.shadowMap.enabled = false;
        walkDone?.();
        walkDone = null;
      }
    }
    // Keep the LED wall off the text: pan the picture just enough that the wall's edge stays
    // in the free area. Smooth, since the wall's screen position moves smoothly with the camera.
    if (free.right > free.left) {
      const wall = screenRect(club!.ledCorners);
      if (Number.isFinite(wall.left) && wall.width < width * 4) {
        if (compact) offY -= Math.min(height * 0.3, Math.max(0, offY - (wall.top - free.top))) * handOver;
        else offX -= Math.min(width * 0.3, Math.max(0, offX - (wall.left - free.left))) * handOver;
      }
    }
    camera.setViewOffset(width, height, offX, offY, width, height);
    camera.updateProjectionMatrix();
    wallQuad = projectWall(club!.ledCorners);
    // How much of the wall is on screen across its middle (phones crop the sides):
    // the meters on it keep inside that part.
    if (wallQuad) {
      const left = (wallQuad[0] + wallQuad[6]) / 2;
      const right = (wallQuad[2] + wallQuad[4]) / 2;
      const across = Math.max(1, right - left);
      club!.led.visible = [Math.min(0.4, Math.max(0, -left / across)), Math.max(0.6, Math.min(1, (width - left) / across))];
    }

    club!.setSection(Math.round(position));
    club!.setMood(position);
    // Reduced motion: every frame is a still one (no drifting haze, dust or easing).
    club!.update(pulse, reduced ? 0 : dt);
    if (composer && !compact) composer.render(dt);
    else renderer.render(scene, camera);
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
      scene: club ? club.scene() : 'hall',
    };
  }

  return {
    entrance,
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
      club?.setSkin(skin);
    },
    setShow(show) {
      pendingShow = show;
      club?.setShow(show);
    },
    setStack(stack) {
      club?.setStack(stack);
    },
    shockwave(strength) {
      if (clock - lastShock < 1 / SHOCK_PER_SECOND) return;
      if (!club) return;
      lastShock = clock;
      club.shockwave(Math.min(1, Math.max(0, strength)));
    },
    setCompact(on) {
      compact = on;
      if (club) views = on ? club.phoneViews : club.views;
      if (!on && !composer) {
        const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: SAMPLES });
        composer = new EffectComposer(renderer, target);
        composer.addPass(new RenderPass(scene, camera));
        bloom = new UnrealBloomPass(new Vector2(width, height), 0.55, 0.6, phase === 'done' ? BLOOM_CLUB : BLOOM_HALL);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        sizeAll();
      }
    },
    era: () => club?.led.index ?? 0,
    screenQuad: () => (club && phase === 'done' ? wallQuad : null),
    setFreeArea(left, top, right, bottom) {
      free.left = left;
      free.top = top;
      free.right = right;
      free.bottom = bottom;
    },
    setReducedMotion(on) {
      reduced = on;
      instant = true;
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(adaptive.ratio);
      sizeAll();
    },
    render,
    stats,
    dispose() {
      club?.dispose();
      hall?.dispose();
      composer?.dispose();
      renderer.dispose();
    },
    gl: () => renderer.getContext(),
    setAdaptive: (on) => adaptive.setEnabled(on),
    setFrameBudget: (fps) => adaptive.setBudget(fps),
    setTooSlow: (handler) => adaptive.onTooSlow(handler),
    /** Lab only: the scene graph, for checks that hide parts one at a time. */
    debug: {
      scene,
      hallNudge,
      get club() {
        return club;
      },
    },
  } as World;
}
