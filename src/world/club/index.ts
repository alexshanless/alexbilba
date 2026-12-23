import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DataTexture,
  DoubleSide, DynamicDrawUsage, Euler, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RGFormat, ShaderMaterial, Shape,
  ShapeGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pulse } from '../../pulse/pulse';
import type { Skin } from '../skin';
import { COLS, LedScreen, ROWS } from './led';

// The club: a room with an LED wall, speaker stacks, a crowd in silhouette, a
// DJ booth and slow light beams, inside a plain building with a doorway.
// It reads only the beat state and the skin. Clean and stylized: flat bold
// color with soft light baked into vertex colors; no textures, no shadows.
//
// Group space: the doorway is at the origin, the room runs toward -Z, the
// floor is y = 0. Draw calls: static shell 1, LED 1, cones 1, crowd 2,
// beams 1, haze 1.

export interface ClubView {
  position: Vector3;
  /** The point the camera looks at, which is also placed on screen by the host. */
  focus: Vector3;
}

const ROOM = { halfWidth: 14, depth: 30, height: 9 };
const DOOR = { halfWidth: 2.2, height: 4.6 };
const WALL = 0.4;
const LED_W = 18;
const LED_H = (LED_W * ROWS) / COLS;
const LED_Y = 1.9 + LED_H / 2;
const LED_Z = -ROOM.depth + 0.55;
const STAGE = { front: -22.6, height: 0.5, halfWidth: 9.5 };
const BOOTH = { z: -24.1, halfWidth: 2.6, depth: 1.1, height: 1.1 };
const STACK = { x: 11.4, z: -24.6, width: 2.4, depth: 1.6, cabinet: 2, count: 3 };
const BEAM_LENGTH = 21;
const BEAMS = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5];

/** Camera positions for the six sections in the club-only mode. The last is also where the drive ends. */
const VIEWS: ClubView[] = [
  { position: new Vector3(0, 4.6, -2.5), focus: new Vector3(0, LED_Y, LED_Z) },
  { position: new Vector3(-8.5, 2.3, -9.5), focus: new Vector3(1.5, 3.6, -24) },
  { position: new Vector3(6.5, 3.1, -17.5), focus: new Vector3(-1.5, LED_Y, LED_Z) },
  { position: new Vector3(-3.6, 2.9, -15.2), focus: new Vector3(-STACK.x + 0.6, 3.1, STACK.z) },
  { position: new Vector3(2.6, 2.7, -18), focus: new Vector3(0, 1.9, BOOTH.z) },
  { position: new Vector3(0, 2.1, -8.5), focus: new Vector3(0, LED_Y - 0.4, LED_Z) },
];

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Painter = (p: Vector3, n: Vector3, out: Color) => void;

/** Places a geometry and bakes its colors from position and normal. */
function piece(geometry: BufferGeometry, matrix: Matrix4, paint: Painter) {
  const g = geometry.applyMatrix4(matrix);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const p = new Vector3();
  const n = new Vector3();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    paint(p, n, c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const turn = (x: number, y: number, z: number, rx: number, ry: number, rz = 0) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1));

const LED_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const LED_FRAGMENT = /* glsl */ `
  uniform sampler2D uGrid;
  uniform vec2 uSize;
  uniform vec3 uBack;
  uniform vec3 uOff;
  uniform vec3 uLit;
  uniform vec3 uPeak;
  varying vec2 vUv;
  void main() {
    vec2 g = vec2(vUv.x, 1.0 - vUv.y) * uSize;
    vec2 cell = floor(g);
    vec2 t = texture2D(uGrid, (cell + 0.5) / uSize).rg;
    float d = length(fract(g) - 0.5);
    float aa = max(fwidth(d), 0.02);
    // Far away the dots blur into their average instead of shimmering.
    float blur = smoothstep(0.08, 0.3, aa);
    float dotMask = mix(1.0 - smoothstep(0.34 - aa, 0.34 + aa, d), 0.36, blur);
    vec3 led = mix(mix(uOff, uLit, t.r), uPeak, t.g);
    gl_FragColor = vec4(mix(uBack, led, dotMask), 1.0);
    #include <colorspace_fragment>
  }`;

const BEAM_VERTEX = /* glsl */ `
  uniform float uLength;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vAlong = clamp(-position.y / uLength, 0.0, 1.0);
    mat4 m = modelMatrix * instanceMatrix;
    vec4 world = m * vec4(position, 1.0);
    vNormal = normalize(mat3(m) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float face = abs(dot(vNormal, vView));
    float a = uStrength * pow(face, 2.2) * pow(1.0 - vAlong, 1.4) * smoothstep(0.0, 0.06, vAlong);
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <colorspace_fragment>
  }`;

const HAZE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    vUv = uv;
    vTint = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

const HAZE_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float a = exp(-dot(c, c) * 2.6) * uStrength;
    gl_FragColor = vec4(vTint * a, 1.0);
    #include <colorspace_fragment>
  }`;

export function createClub(initialSkin: Skin) {
  const group = new Group();
  group.name = 'club';
  const led = new LedScreen();
  const gridTexture = new DataTexture(led.data, COLS, ROWS, RGFormat);
  gridTexture.magFilter = NearestFilter;
  gridTexture.minFilter = NearestFilter;
  gridTexture.generateMipmaps = false;
  gridTexture.unpackAlignment = 1;

  let skin = initialSkin;
  let parts: ReturnType<typeof build> | null = null;
  // Smoothed overall level for the beams and haze: slow, so they breathe, never blink.
  let glow = 0.4;

  function build() {
    const c = (hex: string) => new Color(hex);
    const bg = c(skin.background);
    const lit = c(skin.lit);
    const peak = c(skin.peak);
    const deep = c(skin.deep);
    const ink = c(skin.ink);
    const dim = c(skin.dim);
    const accent = c(skin.accent);
    const ledCentre = new Vector3(0, LED_Y, LED_Z);
    const doorOut = new Vector3(0, 2, 0.5);
    const toLed = new Vector3();

    /** Soft light inside: a gentle sky term plus a glow from the LED wall that fades with distance. */
    const room = (base: Color, glowAmount = 1): Painter => (p, n, out) => {
      out.copy(base).multiplyScalar(0.72 + 0.28 * Math.max(0, n.y) - 0.12 * Math.max(0, -n.y));
      toLed.copy(ledCentre).sub(p);
      const d = toLed.length();
      const facing = Math.max(0, n.dot(toLed.normalize()));
      const g = glowAmount * facing * (1 / (1 + (d * d) / 140));
      out.lerp(lit, Math.min(0.8, g * 0.9));
      // Darker toward the floor corners.
      const corner = smooth(ROOM.halfWidth - 4, ROOM.halfWidth, Math.abs(p.x)) * (1 - smooth(0, 3, p.y));
      out.multiplyScalar(1 - 0.25 * corner);
    };
    const flat = (col: Color): Painter => (_p, _n, out) => {
      out.copy(col);
    };
    /** Outside: the building in deep cobalt, lighter on top, with a pool of light from the door. */
    const outside = (base: Color): Painter => (p, n, out) => {
      out.copy(base).multiplyScalar(0.8 + 0.3 * Math.max(0, n.y));
      const d = p.distanceTo(doorOut);
      out.lerp(lit, Math.min(0.45, 0.7 / (1 + (d * d) / 4)) * Math.max(0.2, n.y + Math.max(0, n.z)));
    };

    const pieces: BufferGeometry[] = [];
    const { halfWidth: hw, depth: dp, height: ht } = ROOM;

    // ---- the room shell, facing inward ----
    pieces.push(piece(new PlaneGeometry(hw * 2, dp, 28, 30), turn(0, 0, -dp / 2, -Math.PI / 2, 0), room(deep, 1.6)));
    pieces.push(piece(new PlaneGeometry(hw * 2, dp, 14, 15), turn(0, ht, -dp / 2, Math.PI / 2, 0), room(ink, 0.6)));
    pieces.push(piece(new PlaneGeometry(dp, ht, 30, 9), turn(-hw, ht / 2, -dp / 2, 0, Math.PI / 2), room(bg)));
    pieces.push(piece(new PlaneGeometry(dp, ht, 30, 9), turn(hw, ht / 2, -dp / 2, 0, -Math.PI / 2), room(bg)));
    pieces.push(piece(new PlaneGeometry(hw * 2, ht, 28, 9), at(0, ht / 2, -dp), room(deep)));
    const front = new Shape().moveTo(-hw, 0).lineTo(hw, 0).lineTo(hw, ht).lineTo(-hw, ht).lineTo(-hw, 0);
    const doorHole = new Shape().moveTo(-DOOR.halfWidth, 0).lineTo(-DOOR.halfWidth, DOOR.height)
      .lineTo(DOOR.halfWidth, DOOR.height).lineTo(DOOR.halfWidth, 0).lineTo(-DOOR.halfWidth, 0);
    front.holes.push(doorHole);
    pieces.push(piece(new ShapeGeometry(front, 4), turn(0, 0, 0, 0, Math.PI), room(bg)));

    // ---- stage, LED frame, truss ----
    const stageDepth = dp + STAGE.front;
    pieces.push(piece(new BoxGeometry(STAGE.halfWidth * 2, STAGE.height, stageDepth), at(0, STAGE.height / 2, (STAGE.front - dp) / 2), room(ink, 1.2)));
    pieces.push(piece(new BoxGeometry(STAGE.halfWidth * 2, 0.08, 0.08), at(0, STAGE.height, STAGE.front), flat(lit)));
    pieces.push(piece(new BoxGeometry(LED_W + 0.8, LED_H + 0.8, 0.5), at(0, LED_Y, LED_Z - 0.3), flat(ink)));
    pieces.push(piece(new BoxGeometry(LED_W + 4, 0.35, 0.35), at(0, LED_Y + LED_H / 2 + 1.1, LED_Z + 2), room(ink, 0.5)));

    // ---- DJ booth ----
    const boothTop = STAGE.height + BOOTH.height;
    pieces.push(piece(new BoxGeometry(BOOTH.halfWidth * 2, BOOTH.height, BOOTH.depth), at(0, STAGE.height + BOOTH.height / 2, BOOTH.z), room(deep, 0.4)));
    pieces.push(piece(new BoxGeometry(BOOTH.halfWidth * 2 - 0.4, 0.12, 0.02), at(0, STAGE.height + BOOTH.height * 0.62, BOOTH.z + BOOTH.depth / 2 + 0.01), flat(lit)));
    pieces.push(piece(new BoxGeometry(BOOTH.halfWidth * 2 + 0.2, 0.08, BOOTH.depth + 0.2), at(0, boothTop, BOOTH.z), flat(dim)));
    for (const x of [-1.3, 1.3]) {
      pieces.push(piece(new CylinderGeometry(0.42, 0.42, 0.06, 24), at(x, boothTop + 0.06, BOOTH.z), room(ink, 0.3)));
    }
    // The one accent: a small lamp on the booth.
    pieces.push(piece(new SphereGeometry(0.07, 10, 8), at(0, boothTop + 0.1, BOOTH.z + 0.35), flat(accent)));

    // ---- speaker cabinets ----
    for (const side of [-1, 1]) {
      for (let k = 0; k < STACK.count; k++) {
        const y = STACK.cabinet / 2 + k * STACK.cabinet;
        pieces.push(piece(new BoxGeometry(STACK.width, STACK.cabinet - 0.06, STACK.depth), at(side * STACK.x, y, STACK.z), room(ink, 0.5)));
        // A thin lit edge on top of each cabinet.
        pieces.push(piece(new BoxGeometry(STACK.width, 0.05, 0.05), at(side * STACK.x, y + STACK.cabinet / 2 - 0.04, STACK.z + STACK.depth / 2), flat(dim)));
      }
    }

    // ---- outside: walls, roof, door frame, a pool of light ----
    const outW = hw + WALL;
    const outD = dp + WALL * 2;
    pieces.push(piece(new ShapeGeometry(front, 4), at(0, 0, WALL), outside(deep)));
    pieces.push(piece(new PlaneGeometry(outD, ht + WALL, 8, 3), turn(-outW, (ht + WALL) / 2, -dp / 2, 0, -Math.PI / 2), outside(deep)));
    pieces.push(piece(new PlaneGeometry(outD, ht + WALL, 8, 3), turn(outW, (ht + WALL) / 2, -dp / 2, 0, Math.PI / 2), outside(deep)));
    pieces.push(piece(new PlaneGeometry(outW * 2, outD, 4, 4), turn(0, ht + WALL, -dp / 2, -Math.PI / 2, 0), outside(deep)));
    pieces.push(piece(new BoxGeometry(outW * 2 + 0.2, 0.7, 0.3), at(0, ht + WALL - 0.35, WALL + 0.15), flat(lit)));
    // Door jambs and lintel, in the peak color so the way in is clear.
    for (const x of [-DOOR.halfWidth - 0.15, DOOR.halfWidth + 0.15]) {
      pieces.push(piece(new BoxGeometry(0.3, DOOR.height + 0.3, WALL + 0.3), at(x, (DOOR.height + 0.3) / 2, WALL / 2), flat(peak)));
    }
    pieces.push(piece(new BoxGeometry(DOOR.halfWidth * 2 + 0.6, 0.3, WALL + 0.3), at(0, DOOR.height + 0.15, WALL / 2), flat(peak)));
    const staticMesh = new Mesh(mergeGeometries(pieces.map((g) => (g.index ? g.toNonIndexed() : g))), new MeshBasicMaterial({ vertexColors: true }));
    pieces.forEach((g) => g.dispose());

    // ---- LED wall ----
    const ledMaterial = new ShaderMaterial({
      vertexShader: LED_VERTEX,
      fragmentShader: LED_FRAGMENT,
      uniforms: {
        uGrid: { value: gridTexture },
        uSize: { value: new Vector2(COLS, ROWS) },
        uBack: { value: ink.clone().multiplyScalar(0.3) },
        uOff: { value: dim.clone().multiplyScalar(0.45) },
        uLit: { value: lit.clone() },
        uPeak: { value: peak.clone() },
      },
    });
    const ledMesh = new Mesh(new PlaneGeometry(LED_W, LED_H), ledMaterial);
    ledMesh.position.set(0, LED_Y, LED_Z);

    // ---- speaker cones, moving with the kick ----
    const cone = new CylinderGeometry(0.18, 1, 0.35, 28, 1, true).applyMatrix4(turn(0, 0, -0.175, -Math.PI / 2, 0));
    const coneParts = [
      piece(cone, new Matrix4(), (p, _n, out) => out.copy(ink).lerp(dim, 0.35 + 0.4 * Math.hypot(p.x, p.y))),
      piece(new TorusGeometry(1, 0.07, 8, 28), new Matrix4(), flat(dim)),
      piece(new SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), turn(0, 0, -0.3, Math.PI / 2, 0), flat(lit)),
    ];
    const coneGeometry = mergeGeometries(coneParts.map((g) => g.toNonIndexed()));
    coneParts.forEach((g) => g.dispose());
    const coneSpots: { x: number; y: number; z: number; r: number; woofer: boolean }[] = [];
    for (const side of [-1, 1]) {
      for (let k = 0; k < STACK.count; k++) {
        const y0 = k * STACK.cabinet;
        const z = STACK.z + STACK.depth / 2 + 0.01;
        coneSpots.push({ x: side * STACK.x, y: y0 + 0.85, z, r: 0.72, woofer: true });
        coneSpots.push({ x: side * STACK.x, y: y0 + 1.68, z, r: 0.22, woofer: false });
      }
    }
    // The cone is open: its visible face is the inside, so draw both sides.
    const cones = new InstancedMesh(coneGeometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), coneSpots.length);
    cones.instanceMatrix.setUsage(DynamicDrawUsage);

    // ---- the crowd, in silhouette with a rim of light from the screen ----
    const rim: Painter = (p, n, out) => {
      out.copy(ink);
      const toward = smooth(0.2, -0.7, n.z) * smooth(0.4, 1.7, p.y);
      out.lerp(lit, toward * 0.55);
      if (n.y > 0.6 && p.y > 1.5) out.lerp(dim, 0.4);
    };
    const body = () => [
      new CapsuleGeometry(0.26, 0.72, 4, 12).applyMatrix4(at(0, 0.72, 0)),
      new CapsuleGeometry(0.15, 0.4, 3, 8).applyMatrix4(turn(0, 1.27, 0, 0, 0, Math.PI / 2)),
      new SphereGeometry(0.17, 14, 10).applyMatrix4(at(0, 1.6, 0)),
    ];
    const person = (armsUp: boolean) => {
      const geos = body();
      if (armsUp) {
        for (const side of [-1, 1]) {
          // Upper arm and forearm in one slim piece from the shoulder, a small hand on top.
          geos.push(new CapsuleGeometry(0.055, 0.6, 3, 6).applyMatrix4(turn(side * 0.43, 1.64, 0, 0, 0, -side * 0.32)));
          geos.push(new SphereGeometry(0.075, 8, 6).applyMatrix4(at(side * 0.55, 2.0, 0)));
        }
      }
      const merged = mergeGeometries(geos.map((g) => g.toNonIndexed()));
      geos.forEach((g) => g.dispose());
      return piece(merged, new Matrix4(), rim);
    };

    const random = seeded(606);
    const spots: { x: number; z: number; s: number; yaw: number; off: number; base: number }[][] = [[], []];
    const clearOf = (x: number, z: number) => VIEWS.every((v) => Math.hypot(v.position.x - x, v.position.z - z) > 2.6);
    for (let z = -6.2; z > STAGE.front + 0.6; z -= 1.35) {
      for (let x = -ROOM.halfWidth + 3.4; x < ROOM.halfWidth - 3.4; x += 1.3) {
        const px = x + (random() - 0.5) * 0.8;
        const pz = z + (random() - 0.5) * 0.7;
        // Thinner toward the door; leave the camera spots clear.
        if (random() < 0.32 * smooth(-12, -6, pz) || !clearOf(px, pz)) continue;
        const up = random() < 0.2 ? 1 : 0;
        spots[up].push({ x: px, z: pz, s: 0.88 + random() * 0.22, yaw: (random() - 0.5) * 0.6, off: (random() - 0.5) * 0.12, base: 0 });
      }
    }
    // The DJ, on the stage behind the booth.
    spots[0].push({ x: 0, z: BOOTH.z - 0.95, s: 1.05, yaw: 0, off: 0.02, base: STAGE.height });
    const crowd = [person(false), person(true)].map((geometry, i) => {
      const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ vertexColors: true }), spots[i].length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      return mesh;
    });

    // ---- light beams from the truss ----
    const beamGeometry = new CylinderGeometry(0.05, 1.05, BEAM_LENGTH, 24, 1, true).applyMatrix4(at(0, -BEAM_LENGTH / 2, 0));
    const beamMaterial = new ShaderMaterial({
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      uniforms: { uColor: { value: peak.clone() }, uStrength: { value: 0.2 }, uLength: { value: BEAM_LENGTH } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    const beams = new InstancedMesh(beamGeometry, beamMaterial, BEAMS.length);
    beams.instanceMatrix.setUsage(DynamicDrawUsage);
    beams.frustumCulled = false;

    // ---- haze: soft glows in front of the screen, on the floor and up in the beams ----
    const hazeMaterial = new ShaderMaterial({
      vertexShader: HAZE_VERTEX,
      fragmentShader: HAZE_FRAGMENT,
      uniforms: { uStrength: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    const hazeSpots = [
      { m: at(0, LED_Y, LED_Z + 1.2).scale(new Vector3(28, 11, 1)), c: lit.clone().multiplyScalar(0.07) },
      { m: turn(0, 0.04, -18, -Math.PI / 2, 0).scale(new Vector3(26, 16, 1)), c: lit.clone().multiplyScalar(0.05) },
      { m: at(0, 7, -15).scale(new Vector3(30, 8, 1)), c: lit.clone().multiplyScalar(0.03) },
      // The pool of light outside the door.
      { m: turn(0, 0.04, 3.5, -Math.PI / 2, 0).scale(new Vector3(9, 8, 1)), c: lit.clone().multiplyScalar(0.3) },
    ];
    const haze = new InstancedMesh(new PlaneGeometry(1, 1), hazeMaterial, hazeSpots.length);
    haze.instanceColor = new InstancedBufferAttribute(new Float32Array(hazeSpots.length * 3), 3);
    hazeSpots.forEach((h, i) => {
      haze.setMatrixAt(i, h.m);
      haze.setColorAt(i, h.c);
    });
    haze.frustumCulled = false;
    haze.renderOrder = 2;
    beams.renderOrder = 3;

    group.add(staticMesh, ledMesh, cones, ...crowd, haze, beams);
    return { staticMesh, ledMesh, ledMaterial, cones, coneSpots, crowd, spots, beams, beamMaterial, haze, hazeMaterial };
  }

  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const v = new Vector3();
  const s = new Vector3();

  function update(pulse: Pulse, dt: number) {
    if (!parts) return;
    const still = dt <= 0;
    led.update(pulse, dt, still);
    gridTexture.needsUpdate = true;

    const target = 0.3 + 0.7 * pulse.level;
    glow = still ? target : glow + (target - glow) * (1 - Math.exp(-dt / 1.2));
    const beat = pulse.beat;

    // Cones: the woofers push out on the kick, the tweeters follow the highs.
    const highs = pulse.levels[26];
    parts.coneSpots.forEach((spot, i) => {
      const push = spot.woofer ? 0.11 * pulse.kick : 0.03 * highs;
      m.compose(v.set(spot.x, spot.y, spot.z + push), q.identity(), s.setScalar(spot.r * (spot.woofer ? 1 + 0.03 * pulse.kick : 1)));
      parts!.cones.setMatrixAt(i, m);
    });
    parts.cones.instanceMatrix.needsUpdate = true;

    // Crowd: a knee dip on each beat, each person a little early or late, and a slow sway.
    parts.crowd.forEach((mesh, k) => {
      parts!.spots[k].forEach((p, i) => {
        const b = beat + p.off;
        const f = b - Math.floor(b);
        // Shallow, so dark figures against the lit floor do not pulse like a strobe.
        const dip = -0.06 * Math.exp(-f * 4.2) * p.s;
        e.set(0, p.yaw, 0.045 * Math.sin((b / 2) * Math.PI));
        m.compose(v.set(p.x, p.base + dip, p.z), q.setFromEuler(e), s.setScalar(p.s));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });

    // Beams: a slow sweep over four bars, steady brightness. No strobes.
    BEAMS.forEach((x, i) => {
      const sweep = Math.sin((beat / 16) * Math.PI * 2 + i * 0.9) * (i % 2 ? -1 : 1);
      e.set(-0.95 - 0.12 * Math.sin((beat / 32) * Math.PI * 2 + i), 0.42 * sweep, 0, 'YXZ');
      m.compose(v.set(x, LED_Y + LED_H / 2 + 1, LED_Z + 2), q.setFromEuler(e), s.set(1, 1, 1));
      parts!.beams.setMatrixAt(i, m);
    });
    parts.beams.instanceMatrix.needsUpdate = true;
    parts.beamMaterial.uniforms.uStrength.value = 0.07 + 0.03 * glow;
    parts.hazeMaterial.uniforms.uStrength.value = 0.8 + 0.3 * glow;
  }

  function disposeParts() {
    if (!parts) return;
    group.traverse((object) => {
      const mesh = object as Mesh;
      mesh.geometry?.dispose();
      (mesh.material as MeshBasicMaterial | undefined)?.dispose();
    });
    group.clear();
    parts = null;
  }

  function setSkin(next: Skin) {
    skin = next;
    disposeParts();
    parts = build();
  }

  parts = build();

  return {
    group,
    update,
    setSkin,
    /** The current LED display, for the readout. */
    mode: () => led.mode,
    views: VIEWS,
    /** Centre of the doorway at floor level, group space. */
    door: new Vector3(0, 0, 0),
    doorHeight: DOOR.height,
    dispose() {
      disposeParts();
      gridTexture.dispose();
    },
  };
}

export type Club = ReturnType<typeof createClub>;
