import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Fog, Group,
  HemisphereLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { BAND_COUNT, type Pulse } from '../pulse/pulse';
import { createClub } from './club';
import { createAdaptiveDpr } from './quality';
import { COBALT, type Skin } from './skin';
import { SHOCK_PER_SECOND, type World, type WorldStats } from './types';

// Grey-box drive: a straight road along -Z, a box car, slab towers lit by the
// shared pulse, and one labeled box per stop. Flat greys plus one color.

export interface DriveParams {
  camHeight: number;
  camDistance: number;
  /** How far past the car the camera looks, in world units. */
  lookAhead: number;
  /** Seconds for the car to close most of the gap to its target. 0 is instant. */
  smoothing: number;
  stopSpacing: number;
  towerCount: number;
  fogNear: number;
  fogFar: number;
  /** Extra degrees of field of view at full speed. */
  speedWiden: number;
}

export type DriveStats = WorldStats;

// Road colors from a skin: the sky is the background, lit slabs and the peak
// cap come straight from it, and every other surface is a shade of the
// background so the scene stays flat. Cobalt gives #1222d6 / #7f9bff / #d6f4ff.
function roadColors(skin: Skin) {
  const bg = new Color(skin.background);
  const lit = new Color(skin.lit);
  return {
    sky: bg.clone(),
    ground: bg.clone().lerp(new Color(skin.ink), 0.1),
    road: new Color(skin.deep),
    dash: lit.clone(),
    unlit: bg.clone().lerp(lit, 0.09),
    lit,
    peak: new Color(skin.peak),
    car: new Color(skin.peak).lerp(new Color('#ffffff'), 0.5),
    stop: bg.clone().lerp(lit, 0.22),
    /** Roadside sign panels: dim, close to the sky, so they read but do not flash past. */
    sign: bg.clone().lerp(lit, 0.12),
  };
}

const BASE_FOV = 50;
/** Road speed (stops per second) that counts as full speed for widening. */
const FULL_SPEED = 1.6;
const SLAB_HEIGHT = 1.1;
const SLAB_GAP = 0.25;
/** Pad shockwave: ring speed through the city (units a second) and how long it runs. */
const SHOCK_SPEED = 90;
const SHOCK_LIFE = 2.2;
const MAX_SLABS = 16;
const ROAD_HALF = 4;
const LEAD_IN = 60;
const LEAD_OUT = 160;
const STOP_AHEAD = 28;
/** Tower meters: quick rise, slow fall, and peak caps that sink about 1.5 slabs a second. */
const RISE_S = 0.03;
const FALL_S = 0.45;
const CAP_FALL_PER_S = 1.5;
/** The club's doorway is this far past the last stop, where the car parks. */
const CLUB_AHEAD = 11;
/** Half the club's width plus a margin: towers keep out of it. */
const CLUB_CLEAR = 16.5;
const CLUB_DEPTH = 31;
/** The arrival camera starts this far (in stops) before the last stop. */
const ARRIVE = 0.6;

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Deterministic random so towers keep their shape between rebuilds.
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Towers {
  mesh: InstancedMesh;
  slabs: number[];
  firstSlab: number[];
  band: number[];
  placements: { x: number; z: number; w: number; d: number }[];
  level: Float32Array;
  peak: Float32Array;
}

export function createDrive(canvas: HTMLCanvasElement, stopLabels: string[], initial: DriveParams): World {
  let skin = COBALT;
  let COLORS = roadColors(skin);
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(COLORS.sky);

  const scene = new Scene();
  scene.fog = new Fog(COLORS.sky, initial.fogNear, initial.fogFar);
  const hemisphere = new HemisphereLight('#ffffff', COLORS.sky, 1.4);
  scene.add(hemisphere);
  scene.add(new AmbientLight('#ffffff', 0.4));
  const sun = new DirectionalLight('#ffffff', 1.4);
  sun.position.set(-30, 60, 20);
  scene.add(sun);

  const camera = new PerspectiveCamera(BASE_FOV, 1, 0.3, 1200);
  const adaptive = createAdaptiveDpr(renderer, () => renderer.setSize(width, height, false));

  // The club at the end of the road: stop 6. Lifted a little so its floor
  // does not fight the road surface running under it.
  const club = createClub(skin);
  scene.add(club.group);
  const last = stopLabels.length - 1;
  const clubZ = () => -last * params.stopSpacing - CLUB_AHEAD;

  let params = { ...initial };
  /** Portrait screens see a narrow slice beside the road: pull the city in. */
  let compact = false;
  let width = 1;
  let height = 1;
  /** Where the car should sit on screen, as fractions of the canvas. */
  const carScreen = { x: 0.7, y: 0.66 };

  // ---- static pieces, rebuilt when spacing or tower count changes ----
  const level = new Group();
  scene.add(level);
  let towers: Towers | null = null;

  const roadLength = () => (stopLabels.length - 1) * params.stopSpacing + LEAD_IN + LEAD_OUT;
  const roadCenterZ = () => LEAD_IN - roadLength() / 2;

  function disposeGroup(group: Group) {
    group.traverse((object) => {
      const mesh = object as Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as MeshLambertMaterial | SpriteMaterial | undefined;
      if (material) {
        (material as SpriteMaterial).map?.dispose();
        material.dispose();
      }
    });
    group.clear();
  }

  function buildLevel() {
    disposeGroup(level);
    const length = roadLength();

    const ground = new Mesh(new PlaneGeometry(800, length + 600), new MeshLambertMaterial({ color: COLORS.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, roadCenterZ());
    level.add(ground);

    const road = new Mesh(new PlaneGeometry(ROAD_HALF * 2, length), new MeshLambertMaterial({ color: COLORS.road }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, roadCenterZ());
    level.add(road);

    const dashCount = Math.ceil(length / 8);
    const dashes = new InstancedMesh(new BoxGeometry(0.25, 0.02, 3), new MeshLambertMaterial({ color: COLORS.dash }), dashCount);
    const m = new Matrix4();
    for (let i = 0; i < dashCount; i++) dashes.setMatrixAt(i, m.makeTranslation(0, 0.01, LEAD_IN - i * 8));
    level.add(dashes);

    club.group.position.set(0, 0.05, clubZ());
    stopLabels.forEach((label, i) => {
      if (i === last) {
        // The last stop is the club: its sign sits above the door.
        const sprite = labelSprite(`${i + 1}  ${label}`);
        sprite.position.set(0, 11.6, clubZ() + 1);
        level.add(sprite);
        return;
      }
      // Ahead of the parked car so it is in view, not beside the camera.
      const z = -i * params.stopSpacing - STOP_AHEAD;
      const box = new Mesh(new BoxGeometry(5, 5, 5), new MeshLambertMaterial({ color: COLORS.stop }));
      const x = compact ? ROAD_HALF + 3 : ROAD_HALF + 6;
      box.position.set(x, 2.5, z);
      level.add(box);
      const sprite = labelSprite(`${i + 1}  ${label}`);
      sprite.position.set(x, 7.4, z);
      level.add(sprite);
    });

    towers = buildTowers();
    level.add(towers.mesh);
  }

  function buildTowers(): Towers {
    const random = seeded(118);
    const count = Math.max(2, Math.round(params.towerCount));
    const length = roadLength();
    const slabs: number[] = [];
    const firstSlab: number[] = [];
    const band: number[] = [];
    const placements: { x: number; z: number; w: number; d: number }[] = [];
    let total = 0;

    for (let t = 0; t < count; t++) {
      const side = t % 2 === 0 ? -1 : 1;
      const along = Math.floor(t / 2) / Math.ceil(count / 2);
      const z = LEAD_IN - along * length - random() * 6;
      const w = 3 + random() * 4;
      const d = 3 + random() * 4;
      const spread = compact ? ROAD_HALF + 4 + random() * 12 : ROAD_HALF + 14 + random() * 40;
      let x = side * (spread + w / 2);
      // Keep clear of the club building.
      if (z < clubZ() + 3 && z > clubZ() - CLUB_DEPTH && Math.abs(x) - w / 2 < CLUB_CLEAR) x = side * (CLUB_CLEAR + w / 2 + random() * 6);
      const n = 6 + Math.floor(random() * (MAX_SLABS - 6 + 1));
      placements.push({ x, z, w, d });
      slabs.push(n);
      firstSlab.push(total);
      // Neighbours along each side read as one sweep from low to high.
      band.push(Math.floor(t / 2) % BAND_COUNT);
      total += n;
    }

    const mesh = new InstancedMesh(new BoxGeometry(1, SLAB_HEIGHT, 1), new MeshLambertMaterial({ color: '#ffffff' }), total);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(total * 3), 3);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    const m = new Matrix4();
    const s = new Matrix4();
    placements.forEach(({ x, z, w, d }, t) => {
      for (let k = 0; k < slabs[t]; k++) {
        m.makeTranslation(x, SLAB_HEIGHT / 2 + k * (SLAB_HEIGHT + SLAB_GAP), z).multiply(s.makeScale(w, 1, d));
        mesh.setMatrixAt(firstSlab[t] + k, m);
        mesh.setColorAt(firstSlab[t] + k, COLORS.unlit);
      }
    });
    mesh.frustumCulled = false;
    return { mesh, slabs, firstSlab, band, placements, level: new Float32Array(count), peak: new Float32Array(count) };
  }

  function labelSprite(text: string) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d')!;
    // Dim signs: a mid cobalt panel close to the sky, so they read but do not
    // flash past. Text in the peak color.
    g.fillStyle = `#${COLORS.sign.getHexString()}`;
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = skin.peak;
    g.font = '600 56px system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(text, 28, 66);
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map: texture, fog: true }));
    sprite.scale.set(8, 2, 1);
    return sprite;
  }

  // ---- the car ----
  const car = new Group();
  const carMaterial = new MeshLambertMaterial({ color: COLORS.car });
  const body = new Mesh(new BoxGeometry(2, 0.6, 4.2), carMaterial);
  body.position.y = 0.55;
  const cabin = new Mesh(new BoxGeometry(1.6, 0.45, 1.9), carMaterial);
  cabin.position.set(0, 1.07, 0.3);
  car.add(body, cabin);
  scene.add(car);

  // ---- motion state ----
  let position = 0;
  let target = 0;
  let speed = 0;
  let fov = BASE_FOV;
  let instant = true;
  let reducedMotion = false;
  let fps = 60;
  const color = new Color();
  const anchor = new Vector3();

  function setTarget(road: number, jump = false) {
    target = road;
    if (jump) instant = true;
  }

  function setParams(next: DriveParams) {
    const rebuild = next.stopSpacing !== params.stopSpacing || next.towerCount !== params.towerCount;
    params = { ...next };
    const fog = scene.fog as Fog;
    fog.near = params.fogNear;
    fog.far = Math.max(params.fogNear + 1, params.fogFar);
    if (rebuild) buildLevel();
  }

  /** Fractions of the canvas where the car should appear. */
  function setCarScreen(x: number, y: number) {
    carScreen.x = x;
    carScreen.y = y;
  }

  function setCompact(on: boolean) {
    if (on === compact) return;
    compact = on;
    buildLevel();
  }

  function setReducedMotion(on: boolean) {
    reducedMotion = on;
    instant = true;
  }

  function resize(w: number, h: number) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setPixelRatio(adaptive.ratio);
    renderer.setSize(width, height, false);
  }

  // Portrait screens see a narrow slice of road, so the car fills the width.
  // Widen the vertical field of view there, capped to keep distortion modest.
  function baseFov() {
    const aspect = width / height;
    if (aspect >= 0.75) return BASE_FOV;
    const k = Math.min(1.6, Math.sqrt(0.75 / aspect));
    return (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * k) * 180) / Math.PI;
  }

  // Aims the camera and returns how far the picture must shift (px) so that
  // `point` lands on carScreen.
  const offset = { x: 0, y: 0 };
  function aim(from: Vector3, at: Vector3, point: Vector3, fovDeg: number) {
    camera.position.copy(from);
    camera.lookAt(at);
    camera.fov = fovDeg;
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    anchor.copy(point).project(camera);
    offset.x = ((anchor.x + 1) / 2) * width - carScreen.x * width;
    offset.y = ((1 - anchor.y) / 2) * height - carScreen.y * height;
  }

  const chasePos = new Vector3();
  const chaseAt = new Vector3();
  const carPoint = new Vector3();
  const doorPos = new Vector3();
  const doorAt = new Vector3();
  const insidePos = new Vector3();
  const insideAt = new Vector3();
  const pathPos = new Vector3();
  const pathAt = new Vector3();
  let muffle = 0;

  // The camera sits straight behind the car, and the picture is shifted so the
  // car lands on carScreen. Arriving at the last stop, the car parks outside the
  // club and the camera goes on through the doorway to a spot in the crowd.
  function frameCamera(z: number) {
    chasePos.set(0, params.camHeight, z + params.camDistance);
    chaseAt.set(0, 0.6, z - params.lookAhead);
    carPoint.set(0, 0.6, z);
    const arrive = ease(last - ARRIVE, last, position);
    // Heard through the club's walls as the car pulls up; open once inside.
    const approach = ease(last - 0.8, last - 0.5, position);
    if (arrive <= 0) {
      aim(chasePos, chaseAt, carPoint, fov);
      camera.setViewOffset(width, height, offset.x, offset.y, width, height);
      camera.updateProjectionMatrix();
      muffle = approach;
      return;
    }
    const door = clubZ();
    doorPos.set(0, 2.4, door + 6);
    doorAt.set(0, 2.6, door - 20);
    const view = club.views[club.views.length - 1];
    insidePos.copy(view.position).add(club.group.position);
    insideAt.copy(view.focus).add(club.group.position);
    const insideFov = baseFov() + 4;

    aim(chasePos, chaseAt, carPoint, fov);
    const ox = offset.x;
    const oy = offset.y;
    aim(insidePos, insideAt, insideAt, insideFov);
    const ix = offset.x;
    const iy = offset.y;

    if (arrive < 0.5) {
      const u = ease(0, 0.5, arrive);
      pathPos.lerpVectors(chasePos, doorPos, u);
      pathAt.lerpVectors(chaseAt, doorAt, u);
    } else {
      const u = ease(0.5, 1, arrive);
      pathPos.lerpVectors(doorPos, insidePos, u);
      pathAt.lerpVectors(doorAt, insideAt, u);
    }
    aim(pathPos, pathAt, pathAt, fov + (insideFov - fov) * arrive);
    camera.setViewOffset(width, height, ox + (ix - ox) * arrive, oy + (iy - oy) * arrive, width, height);
    camera.updateProjectionMatrix();
    const inside = ease(-0.5, 2.5, door - pathPos.z);
    muffle = approach * (1 - inside);
  }

  function updateTowers(pulse: Pulse, dt: number) {
    if (!towers) return;
    const { mesh, slabs, firstSlab, band, level: lv, peak, placements } = towers;
    const still = reducedMotion || dt <= 0;
    const rise = still ? 1 : 1 - Math.exp(-dt / RISE_S);
    const fall = still ? 1 : 1 - Math.exp(-dt / FALL_S);
    const capFall = still ? Infinity : dt * CAP_FALL_PER_S;
    for (let t = 0; t < slabs.length; t++) {
      const n = slabs[t];
      let goal = pulse.levels[band[t]] * n;
      // Pad shockwave: a ring rolls out from the car and each tower jumps as it passes.
      if (shockAge < SHOCK_LIFE && !reducedMotion) {
        const ring = shockAge * SHOCK_SPEED;
        const d = Math.hypot(placements[t].x, placements[t].z - carZ) - ring;
        goal = Math.max(goal, n * shockStrength * Math.exp(-(d * d) / 40));
      }
      lv[t] += (goal - lv[t]) * (goal > lv[t] ? rise : fall);
      peak[t] = Math.max(lv[t], peak[t] - capFall);
      const lit = Math.round(lv[t]);
      const cap = Math.min(n - 1, Math.round(peak[t]));
      for (let k = 0; k < n; k++) {
        if (k === cap && cap >= lit) color.copy(COLORS.peak);
        else if (k < lit) color.copy(COLORS.lit);
        else color.copy(COLORS.unlit);
        mesh.setColorAt(firstSlab[t] + k, color);
      }
    }
    mesh.instanceColor!.needsUpdate = true;
  }

  function render(pulse: Pulse, dt: number) {
    // The world's own clock: the shockwave limit holds in stepped lab runs too.
    clock += Math.max(0, dt);
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    adaptive.frame(dt);

    const before = position;
    if (instant || reducedMotion || params.smoothing <= 0) position = target;
    else position += (target - position) * (1 - Math.exp(-dt / params.smoothing));
    instant = false;
    const rawSpeed = dt > 0 ? Math.abs(position - before) / dt : 0;
    speed += (rawSpeed - speed) * (dt > 0 ? 1 - Math.exp(-dt / 0.12) : 0);

    const z = -position * params.stopSpacing;
    // Parked: bounce on the suspension with the kick. Driving: settle.
    const idle = reducedMotion ? 0 : 1 - Math.min(1, speed / 0.15);
    car.position.set(0, idle * pulse.kick * 0.09, z);
    car.rotation.x = idle * pulse.kick * 0.015;

    const s = Math.min(1, speed / FULL_SPEED);
    const base = baseFov();
    const goalFov = reducedMotion ? base : base + params.speedWiden * s * s * (3 - 2 * s);
    fov = reducedMotion || dt <= 0 ? goalFov : fov + (goalFov - fov) * (1 - Math.exp(-dt / 0.25));

    frameCamera(z);
    shockAge += Math.max(0, dt);
    carZ = z;
    updateTowers(pulse, dt);
    // The club only draws and animates when it is close.
    club.group.visible = position > last - 1.6;
    if (club.group.visible) club.update(pulse, dt);
    renderer.render(scene, camera);
  }

  function stats(): DriveStats {
    return {
      fps,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio(),
      position,
      speed,
      fov: camera.fov,
      muffle,
    };
  }

  let shockAge = Infinity;
  let shockStrength = 0;
  let lastShock = -Infinity;
  let clock = 0;
  let carZ = 0;
  function shockwave(strength: number) {
    if (clock - lastShock < 1 / SHOCK_PER_SECOND) return;
    lastShock = clock;
    shockAge = 0;
    shockStrength = Math.min(1, Math.max(0, strength));
    if (club.group.visible) club.shockwave(shockStrength);
  }

  function setSkin(next: Skin) {
    if (next === skin) return;
    skin = next;
    COLORS = roadColors(skin);
    renderer.setClearColor(COLORS.sky);
    (scene.fog as Fog).color.copy(COLORS.sky);
    hemisphere.groundColor.copy(COLORS.sky);
    carMaterial.color.copy(COLORS.car);
    club.setSkin(skin);
    buildLevel();
  }

  function dispose() {
    disposeGroup(level);
    car.traverse((object) => (object as Mesh).geometry?.dispose());
    carMaterial.dispose();
    club.dispose();
    renderer.dispose();
  }

  buildLevel();
  return {
    setTarget, setParams, setCarScreen, setCompact, setReducedMotion, resize, render, stats, setSkin, shockwave, dispose,
    /** For lab measurements only: read pixels right after render. */
    gl: () => renderer.getContext(),
    setAdaptive: (on: boolean) => adaptive.setEnabled(on),
  };
}

export type Drive = World;
