import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage,
  Euler, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, PlaneGeometry, Points, Quaternion, SRGBColorSpace, ShaderMaterial, SphereGeometry, TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pulse } from '../../pulse/pulse';
import type { Skin } from '../skin';
import type { ShowState, StackLights } from '../types';
import { isPhoneDevice, loadClubAssets } from './assets';
import baked from './baked.json';
import { buildCrowd } from './crowd';
import { LedScreen } from './led';
import { floorMaterial, glowMaterial, roomLights, roomMaterial } from './room';

// The club: a dark room around a huge LED wall, baked in Blender
// (art/blender/bake_club.py) with its light split into three groups, so the
// LED picture, the cobalt rig and one warm accent each light it live. Ceiling
// truss with moving heads throwing soft beams through drifting haze, line
// arrays and subs that move with the kick, a glossy floor that mirrors the
// wall, and a crowd of dancing silhouettes rimmed by the wall's light.
//
// Group space: the back wall (with the door from the hallway) is z = 0, the
// room runs toward -Z, the floor is y = 0. It is the earlier club scaled by
// baked.scale, so the section views keep their framing.

export interface ClubView {
  position: Vector3;
  /** The point the camera looks at, which is also placed on screen by the host. */
  focus: Vector3;
}

const K = baked.scale;
const LED_W = baked.led.width;
const LED_H = baked.led.height;
const [LED_X, LED_Y, LED_Z] = baked.led.center;
const STAGE_FRONT = baked.stage.front;
const HALF = baked.room.halfWidth;
/** Metres a second the pad shockwave rolls through the crowd. */
const SHOCK_SPEED = 14 * K;
/** How much harder the crowd dances in the last era. */
const CONTACT_ENERGY = 1.6;
/** Particles that fly off the wall into the room in the last era. */
const SPILL = 220;
const SPILL_LIFE = 3.2;
const BEAM_LENGTH = 26;
/** How far a stage-truss beam swings either side, at floor level. */
const BEAM_SWEEP = 9;
/** The line arrays (bake_club.py): hung at z -35, inner edge 15.4 from centre; kept clear by 0.6. */
const ARRAY_Z = -35;
const ARRAY_CLEAR = 14.8;
/** The widest floor x a stage beam may aim at, from its pivot, without crossing a line array. */
function beamReach(at: Vector3): number {
  // Worst case is the deepest aim (z -17): the beam crosses the arrays' plane furthest out.
  const f = (ARRAY_Z - at.z) / (-17 - at.z);
  return Math.abs(at.x) + (ARRAY_CLEAR - Math.abs(at.x)) / f;
}
/** The warm accent: a spot raking in from the right of the Intro view (bake_club.py's "amber"). */
const WARM_FROM = new Vector3(15, 11.5, -27);
const WARM_TO = new Vector3(-2.5, 0.4, -10);

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const scaled = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(K);

/**
 * Camera positions for the six sections. Intro is framed like the still
 * (art/blender/club.py): from the back of the floor, the wall to the right,
 * dark room on the left for the text. The rest are the earlier views, scaled.
 */
const VIEWS: ClubView[] = [
  { position: v3(-5, 2.6, -3.4), focus: v3(-2, 4.4, -40.2) },
  { position: scaled(-8.5, 2.3, -9.5), focus: scaled(1.5, 3.6, -24) },
  { position: scaled(6.5, 3.1, -17.5), focus: v3(-1.5 * K, LED_Y, LED_Z) },
  // Stack: far enough back that all four meters fit right of the text.
  { position: v3(-4.5, 3.4, -5.5), focus: v3(0.5, LED_Y - 0.4, LED_Z) },
  // Approach: from the side, so the whole waveform and its four markers fit beside the text.
  { position: scaled(8, 3.4, -8.5), focus: v3(2.6, LED_Y - 0.7, LED_Z) },
  { position: scaled(0, 2.1, -8.5), focus: v3(0, LED_Y - 0.6, LED_Z) },
];

/**
 * Phones see a narrow slice of the room. Intro looks up the floor at the wall;
 * where an era's picture is wide, step back to frame the whole wall.
 */
const PHONE_VIEWS: ClubView[] = VIEWS.map((view, i) =>
  i === 0 ? { position: v3(-1.2, 2.2, -3.4), focus: v3(-0.5, 3.4, -40.2) }
  : i === 2 ? { position: scaled(1.6, 3.3, -4.8), focus: v3(0, LED_Y, LED_Z) }
  // Stack and Approach draw edge to edge: from the back of the floor, square to the wall.
  : i === 3 || i === 4 ? { position: v3(0, 3.4, -0.9), focus: v3(0, LED_Y - 0.3, LED_Z) }
  : view);

/**
 * One light mood per section, all from the same rig and the skin's colors: the rig's hue
 * (from the skin's main color toward its light, peak or accent), how hard the rig and the
 * warm accent burn, and how many beams take the warm color. Blended as the camera moves.
 */
interface Mood {
  /** The rig's color: the skin's main color mixed toward one of its other colors. */
  rigToward: 'lit' | 'peak' | 'accent';
  rigMix: number;
  rig: number;
  warm: number;
  /** Share of the beams tinted warm, 0 to 1. */
  warmBeams: number;
  beams: number;
}
const MOODS: Mood[] = [
  // Intro: cobalt rig, one warm shaft.
  { rigToward: 'lit', rigMix: 0.25, rig: 1, warm: 1, warmBeams: 0, beams: 1 },
  // BuildCore: work lights. The rig drops, the warm accent floods the floor.
  { rigToward: 'lit', rigMix: 0.1, rig: 0.4, warm: 2.4, warmBeams: 0.5, beams: 0.8 },
  // Client work: the rig swings toward the accent, a magenta-violet in Cobalt.
  { rigToward: 'accent', rigMix: 0.5, rig: 1.1, warm: 0.7, warmBeams: 0.25, beams: 1 },
  // Stack: clean and cool, low rig, the wall does the lighting.
  { rigToward: 'peak', rigMix: 0.55, rig: 0.5, warm: 0.25, warmBeams: 0, beams: 0.6 },
  // Approach: bright and even, a pale rig with warm fill.
  { rigToward: 'lit', rigMix: 0.6, rig: 0.8, warm: 1.2, warmBeams: 0.25, beams: 0.8 },
  // Contact: everything on, the warm beams crossing the cobalt ones.
  { rigToward: 'lit', rigMix: 0.15, rig: 1.3, warm: 1.8, warmBeams: 0.5, beams: 1.3 },
];

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const turn = (x: number, y: number, z: number, rx: number, ry: number, rz = 0) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1));

/** Shade a geometry by its position, into vertex colors. */
function painted(geometry: BufferGeometry, paint: (p: Vector3, out: Color) => void) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const p = new Vector3();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    paint(p.fromBufferAttribute(pos, i), c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

const NOISE = /* glsl */ `
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(17.1, 113.7, 61.3))) * 43758.5453); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), u.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), u.x), u.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), u.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), u.x), u.y),
      u.z);
  }
  float haze(vec3 p, float t) {
    return noise3(p * 0.22 + vec3(t * 0.05, -t * 0.03, t * 0.04)) * 0.65 + noise3(p * 0.6 + vec3(-t * 0.08, t * 0.02, 0.0)) * 0.35;
  }`;

const SPILL_VERTEX = /* glsl */ `
  attribute float aAlpha;
  uniform float uSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize / -view.z;
    gl_Position = projectionMatrix * view;
  }`;

const SPILL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(c)) * vAlpha;
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Beams: soft-edged cones, brightest at the lens, broken up by haze that drifts. */
const BEAM_VERTEX = /* glsl */ `
  uniform float uLength;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;
  varying vec3 vTint;
  void main() {
    vAlong = clamp(-position.y / uLength, 0.0, 1.0);
    vTint = instanceColor;
    mat4 m = modelMatrix * instanceMatrix;
    vec4 world = m * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(m) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const BEAM_FRAGMENT = /* glsl */ `
  ${NOISE}
  uniform float uStrength;
  uniform float uTime;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;
  varying vec3 vTint;
  void main() {
    float face = abs(dot(normalize(vNormal), normalize(vView)));
    float core = face * face * face;
    // pow(0.0, y) is undefined in GLSL: at the open end it gave NaN, which bloom smeared into a dashed ring.
    float fall = pow(max(1.0 - vAlong, 1e-4), 1.6) * smoothstep(0.0, 0.04, vAlong);
    float h = haze(vWorld, uTime);
    float a = uStrength * core * fall * (0.35 + 1.3 * h * h);
    gl_FragColor = vec4(vTint * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Haze sheets: soft glows that drift, lit by the wall and the rig. */
const HAZE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vTint;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vTint = instanceColor;
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const HAZE_FRAGMENT = /* glsl */ `
  ${NOISE}
  uniform float uStrength;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vTint;
  varying vec3 vWorld;
  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float h = haze(vWorld, uTime);
    float a = exp(-dot(c, c) * 2.2) * uStrength * (0.3 + 1.2 * h * h);
    gl_FragColor = vec4(vTint * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const linear = (hex: string) => new Color(hex);

export function createClub(initialSkin: Skin) {
  const group = new Group();
  group.name = 'club';
  const phone = isPhoneDevice();
  const led = new LedScreen();
  led.setSkin(initialSkin);
  const ledTexture = new CanvasTexture(led.canvas);
  ledTexture.colorSpace = SRGBColorSpace;
  ledTexture.anisotropy = 4;
  ledTexture.minFilter = LinearMipmapLinearFilter;
  ledTexture.generateMipmaps = true;
  // The wall's average color, read from a tiny copy of its picture: it lights the room.
  const probe = document.createElement('canvas');
  probe.width = 4;
  probe.height = 2;
  const probeContext = probe.getContext('2d', { willReadFrequently: true });
  const ledAverage = new Color(0.2, 0.25, 0.6);
  const ledLevel = { value: 1 };

  const lights = roomLights();
  const white = { value: new Color(1, 1, 1) };
  /** The rig's color and the warm accent's, from the skin. */
  const rig = new Color();
  const warm = new Color();
  const beamTints: Color[] = [];
  let skin = initialSkin;

  /** The skin's colors, for the moods to mix from. */
  const tone = { background: new Color(), lit: new Color(), peak: new Color(), accent: new Color() };
  function applySkin() {
    tone.background.copy(linear(skin.background));
    tone.lit.copy(linear(skin.lit));
    tone.peak.copy(linear(skin.peak));
    tone.accent.copy(linear(skin.accent));
    // The warm light: the accent, pulled toward amber.
    warm.copy(tone.accent).lerp(new Color('#ffa040'), 0.45);
    white.value.copy(tone.peak);
  }
  applySkin();
  /** Where the camera is between sections, for the light mood. */
  let moodAt = 0;
  /** The Stack groups' live state from the page: each group has a pair of stage heads at the Stack section. */
  let stack: StackLights | null = null;
  const stackTints = [0, 1, 2, 3].map(() => new Color());
  const groupTint = new Color();
  const mood = { rig: 1, warm: 1, warmBeams: 0, beams: 1 };
  const moodRig = new Color();
  const moodTint = new Color();
  /** The loaded record's brand light, and how far the rig has moved to it (eased, 0 to 1). */
  const brand = new Color();
  let brandWant = 0;
  let brandMix = 0;
  /** 1 while the Projects picture is on the wall: the stage beams stay low so they keep off it. */
  let screenOn = 0;
  function applyMood() {
    const i = Math.min(MOODS.length - 2, Math.floor(moodAt));
    const f = Math.min(1, Math.max(0, moodAt - i));
    const t = f * f * (3 - 2 * f);
    const a = MOODS[i];
    const b = MOODS[i + 1];
    moodRig.copy(tone.background).lerp(tone[a.rigToward], a.rigMix);
    moodTint.copy(tone.background).lerp(tone[b.rigToward], b.rigMix);
    rig.copy(moodRig).lerp(moodTint, t);
    mood.rig = a.rig + (b.rig - a.rig) * t;
    mood.warm = a.warm + (b.warm - a.warm) * t;
    mood.warmBeams = a.warmBeams + (b.warmBeams - a.warmBeams) * t;
    mood.beams = a.beams + (b.beams - a.beams) * t;
  }

  // Spill particles: position, velocity and age on the CPU, one draw call.
  const spillPositions = new Float32Array(SPILL * 3);
  const spillAlpha = new Float32Array(SPILL);
  const spillVelocity = new Float32Array(SPILL * 3);
  const spillAge = new Float32Array(SPILL).fill(SPILL_LIFE);
  let spillNext = 0;
  let spillSeed = 99;
  const spillRandom = () => {
    spillSeed = (spillSeed * 1664525 + 1013904223) >>> 0;
    return spillSeed / 4294967296;
  };

  // ---- LED wall: the era picture, as drawn; it is its own light ----
  const ledMaterial = new MeshBasicMaterial({ map: ledTexture, fog: false });
  ledMaterial.color.setScalar(1.35);
  // An LED wall's black is black: a contrast curve on the picture keeps its dark parts dark and
  // its colors deep, where the tone curve would lift a dark blue field into a bright blue panel.
  ledMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n  diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.7));',
    );
  };
  const ledMesh = new Mesh(new PlaneGeometry(LED_W, LED_H), ledMaterial);
  ledMesh.position.set(LED_X, LED_Y, LED_Z);
  group.add(ledMesh);

  // ---- speaker cones on the subs, moving with the kick ----
  const cone = new CylinderGeometry(0.18, 1, 0.3, 28, 1, true).applyMatrix4(turn(0, 0, -0.15, -Math.PI / 2, 0));
  const coneParts = [
    painted(cone, (p, out) => out.setRGB(0.01, 0.01, 0.012).lerp(new Color(0.05, 0.05, 0.06), Math.hypot(p.x, p.y))),
    painted(new TorusGeometry(1, 0.06, 8, 28), (_p, out) => out.setRGB(0.03, 0.03, 0.035)),
    painted(new SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(turn(0, 0, -0.26, Math.PI / 2, 0)), (_p, out) => out.setRGB(0.05, 0.05, 0.06)),
  ];
  const cones = new InstancedMesh(mergeGeometries(coneParts), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), baked.cones.length);
  coneParts.forEach((g) => g.dispose());
  cones.instanceMatrix.setUsage(DynamicDrawUsage);
  cones.visible = false;
  group.add(cones);

  // ---- beams: the stage truss fans toward the crowd, the middle truss points down, one warm shaft ----
  // The fixtures that throw beams are moving heads: the page draws their yoke and head, which
  // turn with the beam; the beam leaves from the lens.
  const beamSources = baked.fixtures.filter((f) => f.moving).map((f) => ({ pivot: v3(f.pivot[0], f.pivot[1], f.pivot[2]), row: f.row }));
  const beamCount = beamSources.length + 1;
  const beamGeometry = new CylinderGeometry(0.04, 1.1, BEAM_LENGTH, 32, 1, true).translate(0, -BEAM_LENGTH / 2, 0);
  const beamMaterial = new ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: { uStrength: { value: 0.2 }, uLength: { value: BEAM_LENGTH }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const beams = new InstancedMesh(beamGeometry, beamMaterial, beamCount);
  beams.instanceMatrix.setUsage(DynamicDrawUsage);
  beams.instanceColor = new InstancedBufferAttribute(new Float32Array(beamCount * 3), 3);
  beams.frustumCulled = false;
  beams.renderOrder = 3;
  for (let i = 0; i < beamCount; i++) beamTints.push(new Color());
  group.add(beams);

  // ---- moving heads: a yoke that pans, a head that tilts, a lens lit in the beam's color ----
  const shade = (geometry: BufferGeometry, body: number, lens = 0) => painted(geometry, (p, out) => {
    // Unlit: a faint top light on the upper half, so the shapes read against the dark ceiling.
    const v = body * (1 + 1.5 * Math.max(0, p.y));
    out.setRGB(v, v, v * 1.15);
    if (lens && p.y < -0.255) out.setScalar(lens);
  });
  const headParts = [
    shade(new CylinderGeometry(0.2, 0.23, 0.52, 20).translate(0, 0, 0), 0.018),
    shade(new CylinderGeometry(0.17, 0.17, 0.02, 20).translate(0, -0.265, 0), 0.02, 3.2),
  ];
  const heads = new InstancedMesh(mergeGeometries(headParts), new MeshBasicMaterial({ vertexColors: true }), beamSources.length);
  heads.instanceColor = new InstancedBufferAttribute(new Float32Array(beamSources.length * 3), 3);
  const yokeParts = [-0.26, 0.26].map((x) => shade(new BoxGeometry(0.06, 0.55, 0.3).translate(x, 0.18, 0), 0.02));
  const yokes = new InstancedMesh(mergeGeometries(yokeParts), new MeshBasicMaterial({ vertexColors: true }), beamSources.length);
  headParts.forEach((g) => g.dispose());
  yokeParts.forEach((g) => g.dispose());
  for (const mesh of [heads, yokes]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const pan = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const lensAt = new Vector3();

  // ---- haze: soft drifting glows in front of the wall, over the floor and up in the beams ----
  const hazeMaterial = new ShaderMaterial({
    vertexShader: HAZE_VERTEX,
    fragmentShader: HAZE_FRAGMENT,
    uniforms: { uStrength: { value: 1 }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const hazeSpots = [
    { m: new Matrix4().makeTranslation(0, LED_Y, LED_Z + 2).scale(v3(40, 16, 1)), source: 'led', k: 0.03 },
    { m: turn(0, 0.3, -24, -Math.PI / 2, 0).scale(v3(36, 22, 1)), source: 'led', k: 0.035 },
    { m: new Matrix4().makeTranslation(0, 9, -26).scale(v3(42, 10, 1)), source: 'rig', k: 0.05 },
    { m: new Matrix4().makeTranslation(4, 4, -14).scale(v3(26, 9, 1)), source: 'warm', k: 0.012 },
  ] as const;
  const haze = new InstancedMesh(new PlaneGeometry(1, 1), hazeMaterial, hazeSpots.length);
  haze.instanceColor = new InstancedBufferAttribute(new Float32Array(hazeSpots.length * 3), 3);
  hazeSpots.forEach((h, i) => haze.setMatrixAt(i, h.m));
  haze.frustumCulled = false;
  haze.renderOrder = 2;
  group.add(haze);

  // ---- spill: light that leaves the wall and drifts into the room ----
  const spillGeometry = new BufferGeometry();
  spillGeometry.setAttribute('position', new BufferAttribute(spillPositions, 3).setUsage(DynamicDrawUsage));
  spillGeometry.setAttribute('aAlpha', new BufferAttribute(spillAlpha, 1).setUsage(DynamicDrawUsage));
  const spillMaterial = new ShaderMaterial({
    vertexShader: SPILL_VERTEX,
    fragmentShader: SPILL_FRAGMENT,
    uniforms: { uColor: { value: white.value }, uSize: { value: 90 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const spill = new Points(spillGeometry, spillMaterial);
  spill.frustumCulled = false;
  spill.renderOrder = 4;
  group.add(spill);

  // ---- the baked room and the crowd, once loaded: they fade in ----
  type Loaded = { crowd: ReturnType<typeof buildCrowd>; meshes: Mesh[] };
  let loaded: Loaded | null = null;
  let disposed = false;
  const ready = loadClubAssets().then((assets) => {
    if (disposed) return;
    const room = new Mesh(assets.room.geometry, roomMaterial(assets.light, lights));
    const floor = new Mesh(assets.floor.geometry, floorMaterial(assets.light, lights, ledTexture, ledLevel));
    const glow = new Mesh(assets.glow.geometry, glowMaterial(lights, white));
    for (const [mesh, part] of [[room, assets.room], [floor, assets.floor], [glow, assets.glow]] as const) {
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(part.matrix);
    }
    const crowd = buildCrowd(
      { xMin: -HALF + 3.6, xMax: HALF - 3.6, zMin: STAGE_FRONT + 0.9, zMax: -6.5 },
      [...VIEWS, ...PHONE_VIEWS],
      seeded(606),
      {
        sheet: assets.crowd,
        lights: { led: lights.led, warm: lights.warm, ready: lights.ready },
        count: phone ? 600 : 1150,
        dj: v3(...(baked.dj as [number, number, number])),
        ledAt: v3(LED_X, LED_Y, LED_Z),
        warmAt: WARM_TO,
        warmRadius: 7,
      },
    );
    for (const mesh of [room, floor, glow]) mesh.frustumCulled = false;
    group.add(room, floor, glow, crowd.mesh);
    cones.visible = true;
    loaded = { crowd, meshes: [room, floor, glow, crowd.mesh] };
  }).catch((error) => console.error('club assets', error));

  const m = new Matrix4();
  const q = new Quaternion();
  const v = new Vector3();
  const s = new Vector3();
  const down = new Vector3(0, -1, 0);
  const aim = new Vector3();
  const hazeTint = new Color();

  /** Crowd energy: 1 normally, more in the last era. Eased so it builds and fades. */
  let energy = 1;
  let section = 0;
  let clock = 0;
  // Smoothed overall level for the beams and haze: slow, so they breathe, never blink.
  let glow = 0.4;

  /** The wall's average color, read back at most READ_EVERY seconds apart (a read stalls the GPU). */
  const ledTarget = new Color();
  let ledTargetSet = false;
  let sinceRead = Infinity;
  const READ_EVERY = 0.1;
  function readLed(dt: number, drew: boolean) {
    sinceRead += Math.max(0, dt);
    if (drew && (sinceRead >= READ_EVERY || dt <= 0)) {
      sinceRead = 0;
      sampleLed();
    }
    if (!ledTargetSet) return;
    // Eased every frame: the room follows the wall's picture without flicker.
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt / 0.35);
    ledAverage.lerp(ledTarget, k);
  }
  function sampleLed() {
    if (!probeContext) return;
    probeContext.drawImage(led.canvas, 0, 0, probe.width, probe.height);
    const d = probeContext.getImageData(0, 0, probe.width, probe.height).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = (d.length / 4) * 255;
    ledTarget.setRGB(r / n, g / n, b / n, SRGBColorSpace);
    ledTargetSet = true;
  }

  function update(pulse: Pulse, dt: number) {
    const still = dt <= 0;
    // Paused: everything that moves on its own clock slows to a stop with the music
    // (pulse.rest), and the lights come down a little. The LED wall, fully at rest,
    // holds its picture but still changes era with the sections while paused.
    const calm = 1 - pulse.rest;
    const moving = Math.max(0, dt) * calm;
    clock += moving;
    led.setSection(section);
    // Uploaded only when the picture changed: a held (paused) picture costs nothing.
    const drew = led.update(pulse, still ? dt : moving, still, pulse.rest);
    if (drew) ledTexture.needsUpdate = true;
    readLed(dt, drew);
    const wantEnergy = led.era === 'flow' ? CONTACT_ENERGY : 1;
    energy = still ? wantEnergy : energy + (wantEnergy - energy) * (1 - Math.exp(-dt / 1.5));
    updateSpill(moving, still);
    const target = 0.3 + 0.7 * pulse.level;
    glow = still ? target : glow + (target - glow) * (1 - Math.exp(-dt / 1.2));
    const beat = pulse.beat;

    // Fade the room in once it has loaded.
    if (loaded) lights.ready.value = still ? 1 : Math.min(1, lights.ready.value + dt / 0.9);
    // Live light: the wall by its picture, the rig breathing with the music.
    // A site on the wall is mostly white: it lights the room less than the eras do, so the
    // room keeps its dark and the record's color reads.
    const near = screenOn * Math.max(0, 1 - Math.abs(moodAt - 2) / 0.7);
    lights.led.value.copy(ledAverage);
    // With a record loaded, the wall's light leans to its brand color too.
    if (brandMix > 0.001) lights.led.value.lerp(brand, 0.6 * brandMix * near);
    lights.led.value.multiplyScalar(3.2 * (1 + 0.6 * led.spill) * (1 - 0.72 * near));
    applyMood();
    // A record's color: over about a second, never a jump.
    brandMix = still ? brandWant : brandMix + (brandWant - brandMix) * (1 - Math.exp(-Math.max(0, dt) / 0.45));
    if (brandMix > 0.001) rig.lerp(brand, 0.85 * brandMix);
    lights.rig.value.copy(rig).multiplyScalar((0.8 + 0.35 * glow) * mood.rig * (1 - 0.18 * pulse.rest));
    lights.warm.value.copy(warm).multiplyScalar(1.1 * mood.warm);
    ledLevel.value = 1.4 * (1 - 0.12 * pulse.rest);

    // Cones: the woofers push out on the kick.
    const thump = shockAge < 0.3 ? shockStrength * Math.exp(-shockAge * 12) : 0;
    baked.cones.forEach((c, i) => {
      const push = 0.08 * Math.max(pulse.kick, thump);
      m.compose(v.set(c.at[0], c.at[1], c.at[2] + push), q.identity(), s.setScalar(c.r * (1 + 0.03 * pulse.kick)));
      cones.setMatrixAt(i, m);
    });
    cones.instanceMatrix.needsUpdate = true;

    // Pad shockwave: a jump that rolls from the stage to the back.
    shockAge += Math.max(0, dt);
    const wave = shockAge < 2.5 ? shockStrength : 0;
    loaded?.crowd.update(beat, wave ? (_x, z) => {
      const t = shockAge - (STAGE_FRONT - z) / -SHOCK_SPEED;
      return t > 0 && t < 0.45 ? wave * 0.32 * Math.sin((t / 0.45) * Math.PI) : 0;
    } : undefined, energy);

    // Beams: a slow sweep over four bars, steady brightness. No strobes.
    // At Projects the site on the wall stays clear: the stage beams, which cross it, dim.
    const keepOff = screenOn * Math.max(0, 1 - Math.abs(moodAt - 2) / 0.7);
    const stackOn = Math.max(0, 1 - Math.abs(moodAt - 3) / 0.7);
    beamSources.forEach((b, i) => {
      const sweep = Math.sin((beat / 16) * Math.PI * 2 + i * 0.9) * (i % 2 ? -1 : 1);
      const at = b.pivot;
      if (b.row === 0) {
        // The outer heads would swing through the hanging line arrays (and draw a hard disc where
        // the cone meets the cabinet): their sweep narrows so it never leaves the gap. The fan
        // keeps its shape; the inner heads are unchanged.
        const reach = beamReach(at);
        const amp = Math.min(BEAM_SWEEP, (reach - Math.abs(at.x)) / 2);
        const centre = Math.sign(at.x) * Math.min(Math.abs(at.x) * 1.3, reach - amp);
        aim.set(centre + amp * sweep, 0, -12 - 5 * Math.sin((beat / 32) * Math.PI * 2 + i));
      }
      else aim.set(at.x + 4 * sweep, 0, at.z + 6);
      aim.sub(at).normalize();
      q.setFromUnitVectors(down, aim);
      // The head tilts along the beam; the yoke only pans, its arms across the tilt axis.
      m.compose(at, q, s.set(1, 1, 1));
      heads.setMatrixAt(i, m);
      m.compose(at, pan.setFromAxisAngle(up, Math.atan2(aim.x, aim.z)), s);
      yokes.setMatrixAt(i, m);
      lensAt.copy(aim).multiplyScalar(0.27).add(at);
      m.compose(lensAt, q, s);
      beams.setMatrixAt(i, m);
      const warmBeam = (i % 4) / 4 < mood.warmBeams - 0.01;
      const tint = beamTints[i].copy(warmBeam ? warm : i % 3 === 1 ? white.value : rig).multiplyScalar(b.row === 0 ? 1 - 0.75 * keepOff : 0.6);
      // At Stack, the stage truss's eight heads are four pairs, one per group, left to right as on the
      // wall: each pair in its group's color, as lit as the group (out at 0, up while its fader is held).
      if (stack && b.row === 0 && stackOn > 0) {
        const g = Math.max(0, Math.min(3, Math.floor((at.x + 16) / 8)));
        groupTint.copy(stackTints[g]).multiplyScalar(3 * stack.light[g]);
        tint.lerp(groupTint, stackOn);
      }
      beams.setColorAt(i, tint);
      heads.setColorAt(i, moodTint.copy(tint).multiplyScalar(0.4 + 0.6 * lights.ready.value));
    });
    heads.instanceMatrix.needsUpdate = true;
    heads.instanceColor!.needsUpdate = true;
    yokes.instanceMatrix.needsUpdate = true;
    // The warm shaft drifts a little.
    const last = beamSources.length;
    aim.copy(WARM_TO).add(v.set(Math.sin(clock * 0.2) * 1.5, 0, Math.cos(clock * 0.15))).sub(WARM_FROM).normalize();
    m.compose(WARM_FROM, q.setFromUnitVectors(down, aim), s.set(1.5, 1.2, 1.5));
    beams.setMatrixAt(last, m);
    beams.setColorAt(last, beamTints[last].copy(warm).multiplyScalar(0.9 * Math.min(1.5, mood.warm)));
    beams.instanceMatrix.needsUpdate = true;
    beams.instanceColor!.needsUpdate = true;
    beamMaterial.uniforms.uStrength.value = (0.3 + 0.1 * glow) * mood.beams * (1 + 0.5 * (energy - 1)) * (1 + 0.5 * led.spill) * lights.ready.value * (1 - 0.25 * pulse.rest);
    beamMaterial.uniforms.uTime.value = clock;

    hazeSpots.forEach((h, i) => {
      const source = h.source === 'led' ? lights.led.value : h.source === 'rig' ? rig : warm;
      haze.setColorAt(i, hazeTint.copy(source).multiplyScalar(h.k));
    });
    haze.instanceColor!.needsUpdate = true;
    hazeMaterial.uniforms.uStrength.value = (0.8 + 0.3 * glow + 0.7 * led.spill) * lights.ready.value * (1 - 0.15 * pulse.rest);
    hazeMaterial.uniforms.uTime.value = clock;
  }

  /** Particles that left the wall's picture carry on into the room, then fade. */
  function updateSpill(dt: number, still: boolean) {
    for (const exit of led.exits) {
      if (still) break;
      const i = spillNext;
      spillNext = (spillNext + 1) % SPILL;
      spillPositions[i * 3] = LED_X + (exit.u - 0.5) * LED_W;
      spillPositions[i * 3 + 1] = LED_Y + (0.5 - exit.v) * LED_H;
      spillPositions[i * 3 + 2] = LED_Z + 0.15;
      spillVelocity[i * 3] = exit.dx * LED_W * 0.5 + (spillRandom() - 0.5) * 0.8;
      spillVelocity[i * 3 + 1] = -exit.dy * LED_H * 0.5 + (spillRandom() - 0.3) * 0.7;
      spillVelocity[i * 3 + 2] = 1.7 + spillRandom() * 3.2;
      spillAge[i] = 0;
    }
    led.exits.length = 0;
    for (let i = 0; i < SPILL; i++) {
      const age = (spillAge[i] = Math.min(SPILL_LIFE, spillAge[i] + dt));
      for (let k = 0; k < 3; k++) spillPositions[i * 3 + k] += spillVelocity[i * 3 + k] * dt;
      // Fade in fast, out slowly: no particle pops.
      spillAlpha[i] = age >= SPILL_LIFE ? 0 : Math.min(1, age / 0.25) * (1 - age / SPILL_LIFE) * 0.8;
    }
    spillGeometry.attributes.position.needsUpdate = true;
    spillGeometry.attributes.aAlpha.needsUpdate = true;
  }

  let shockAge = Infinity;
  let shockStrength = 0;
  /** Starts a pad shockwave. The host rate-limits these. */
  function shockwave(strength: number) {
    shockAge = 0;
    shockStrength = strength;
  }

  function setSkin(next: Skin) {
    skin = next;
    led.setSkin(next);
    applySkin();
  }

  return {
    group,
    update,
    setSkin,
    shockwave,
    /** Resolves when the baked room and crowd are in the scene. */
    ready,
    /** The LED wall's era, for the readout. */
    scene: () => led.era,
    /** The section the camera is at; the LED scene follows on a beat. */
    setSection(index: number) {
      section = index;
    },
    /** Where the camera is between sections, 0 to 5: the light mood blends between them. */
    setMood(position: number) {
      moodAt = position;
    },
    /** Two opposite corners of the LED wall, group space. */
    ledCorners: [v3(LED_X - LED_W / 2, LED_Y - LED_H / 2, LED_Z), v3(LED_X + LED_W / 2, LED_Y + LED_H / 2, LED_Z)],
    setStack(next: StackLights) {
      if (next.colors !== stack?.colors) next.colors.forEach((c, i) => stackTints[i]?.set(c));
      stack = next;
      led.setStack(next);
    },
    setShow(show: ShowState) {
      led.setShow(show);
      if (show.tint) brand.copy(linear(show.tint));
      brandWant = show.tint ? 1 : 0;
      screenOn = show.screen ? 1 : 0;
    },
    /** The LED wall's picture. */
    led,
    views: VIEWS,
    phoneViews: PHONE_VIEWS,
    /** The door in the back wall from the hallway: centre at floor level, group space. */
    door: v3(...(baked.door.center as [number, number, number])),
    doorSize: { width: baked.door.width, height: baked.door.height },
    dispose() {
      disposed = true;
      group.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose();
        (mesh.material as MeshBasicMaterial | undefined)?.dispose();
      });
      group.clear();
      ledTexture.dispose();
      loaded = null;
    },
  };
}

export type Club = ReturnType<typeof createClub>;
