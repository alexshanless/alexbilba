import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  type Texture, Vector3,
} from 'three';

// The crowd: dancers from a baked sprite sheet (art/blender/bake_crowd.py), one
// instanced draw. Eight dances, sixteen frames over two beats, so the sheet
// moves with the music: knees bend on the beat, fists pump, phones film. Each
// figure turns to face the camera about its own vertical axis. The sheet holds
// the light on their edges, not their color: the stage rim takes the LED
// wall's live color, the warm rim the accent, and both fade with distance from
// their source. Nobody stands in front of a camera spot.

export interface CrowdArea {
  xMin: number;
  xMax: number;
  /** Nearest the stage. */
  zMin: number;
  /** Nearest the door. */
  zMax: number;
}

export interface CameraSpot {
  position: Vector3;
  focus: Vector3;
}

const COLS = 16;
const ROWS = 8;
/** One sprite cell in metres, at scale 1 (art/blender/bake_crowd.py). */
const CELL = { w: 1.5, h: 2.4, foot: 0.05 };
/** How often each dance appears: filming (row 3) stays rare. */
// Dances by share. Each dance has its own head (bake_crowd.py: cap, long hair, beanie, ponytail,
// afro, bun, hood, short), so the mix also mixes outlines.
const ROW_WEIGHTS = [0.15, 0.13, 0.15, 0.08, 0.12, 0.12, 0.12, 0.13];

const VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aLook;  // scale, row, phase
  attribute vec2 aLight; // reach of the stage light, of the warm light
  attribute float aLift;
  uniform float uBeat;
  uniform float uEnergy;
  varying vec2 vUv;
  varying vec2 vLight;
  varying float vCell;
  void main() {
    float s = aLook.x;
    vec3 to = cameraPosition - aPos;
    vec2 flat2 = normalize(to.xz + vec2(1e-4));
    vec3 right = vec3(flat2.y, 0.0, -flat2.x);
    float hop = max(0.0, uEnergy - 1.0) * step(0.66, fract(aLook.z * 7.3)) * 0.16 * abs(sin(3.14159 * (uBeat + aLook.z)));
    vec3 p = aPos + right * position.x * ${CELL.w.toFixed(2)} * s
      + vec3(0.0, (position.y + 0.5) * ${CELL.h.toFixed(2)} * s - ${CELL.foot.toFixed(2)} * s + aLift + hop, 0.0);
    float frame = floor(mod((uBeat + aLook.z) * ${(COLS / 2).toFixed(1)}, ${COLS.toFixed(1)}));
    vec2 cell = position.xy + 0.5;
    vUv = vec2((frame + cell.x) / ${COLS.toFixed(1)}, 1.0 - (aLook.y + 1.0 - cell.y) / ${ROWS.toFixed(1)});
    vLight = aLight;
    vCell = cell.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uSheet;
  uniform vec3 uLed;
  uniform vec3 uWarm;
  uniform vec3 uInk;
  uniform float uReady;
  varying vec2 vUv;
  varying vec2 vLight;
  varying float vCell;
  void main() {
    vec4 t = texture2D(uSheet, vUv);
    float a = smoothstep(0.25, 0.6, t.a);
    if (a < 0.02) discard;
    // A floor under each channel: compression noise inside the dark bodies stays black.
    vec3 e = max(t.rgb - 0.06, 0.0) / 0.94;
    // The stage rim, strongest on the top of the figure: heads and raised hands are what read.
    float crown = 1.0 + 1.4 * smoothstep(0.56, 0.72, vCell);
    vec3 c = uInk + pow(e.r, 1.5) * uLed * vLight.x * 2.6 * crown + e.g * e.g * e.g * uWarm * vLight.y * 1.6 + e.b * vec3(0.6, 0.68, 0.9) * 0.45;
    gl_FragColor = vec4(c * uReady, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function gaussian(random: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-6, random()))) * Math.cos(2 * Math.PI * random());
}

export interface CrowdLights {
  led: { value: Color };
  warm: { value: Color };
  ready: { value: number };
}

export function buildCrowd(
  area: CrowdArea,
  spots: CameraSpot[],
  random: () => number,
  options: {
    sheet: Texture;
    lights: CrowdLights;
    count: number;
    dj: Vector3;
    /** Where the LED wall is, and where the warm light lands: each lights the figures near it. */
    ledAt: Vector3;
    warmAt: Vector3;
    warmRadius: number;
  },
) {
  const people: { x: number; z: number; base: number; scale: number; row: number; phase: number }[] = [];

  /**
   * Nobody near a camera spot or in the first metres of its view, and fewer people for a
   * while after that: the front rows near a camera are a few heads that read, not a wall.
   */
  function clear(x: number, z: number) {
    let nearest = Infinity;
    for (const spot of spots) {
      const dx = x - spot.position.x;
      const dz = z - spot.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.2) return false;
      const fx = spot.focus.x - spot.position.x;
      const fz = spot.focus.z - spot.position.z;
      const len = Math.hypot(fx, fz) || 1;
      const along = (dx * fx + dz * fz) / len;
      const side = Math.abs(dx * fz - dz * fx) / len;
      if (along > 0 && along < 6 && side < 0.9 + along * 0.45) return false;
      nearest = Math.min(nearest, d);
    }
    const t = Math.min(1, Math.max(0, (nearest - 3.2) / 6));
    return random() < 0.25 + 0.75 * t * t * (3 - 2 * t);
  }

  const grid = new Map<string, { x: number; z: number }[]>();
  const key = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
  function free(x: number, z: number, spacing: number) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const p of grid.get(key(x + i, z + j)) ?? []) if (Math.hypot(p.x - x, p.z - z) < spacing) return false;
      }
    }
    return true;
  }
  function pickRow() {
    let r = random();
    let row = 0;
    while (row < ROW_WEIGHTS.length - 1 && r > ROW_WEIGHTS[row]) r -= ROW_WEIGHTS[row++];
    return row;
  }

  const depth = area.zMax - area.zMin;
  let tries = 0;
  while (people.length < options.count && tries++ < options.count * 40) {
    // Packed at the front, looser toward the back.
    const x = area.xMin + random() * (area.xMax - area.xMin) + gaussian(random) * 0.2;
    const z = area.zMin + depth * random() ** 1.5;
    if (x < area.xMin || x > area.xMax || !clear(x, z)) continue;
    const spacing = 0.5 + 0.35 * ((z - area.zMin) / depth);
    if (!free(x, z, spacing)) continue;
    const list = grid.get(key(x, z)) ?? [];
    list.push({ x, z });
    grid.set(key(x, z), list);
    people.push({ x, z, base: 0, scale: 0.92 + random() * 0.16, row: pickRow(), phase: (random() - 0.5) * 0.3 + Math.floor(random() * 2) });
  }
  // The DJ behind the decks: the groove.
  people.push({ x: options.dj.x, z: options.dj.z, base: options.dj.y, scale: 1, row: 2, phase: 0 });

  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  const pos = new Float32Array(people.length * 3);
  const look = new Float32Array(people.length * 3);
  const light = new Float32Array(people.length * 2);
  const lift = new Float32Array(people.length);
  people.forEach((p, i) => {
    pos.set([p.x, p.base, p.z], i * 3);
    look.set([p.scale, p.row, p.phase], i * 3);
    const dLed = Math.hypot(p.x - options.ledAt.x, p.z - options.ledAt.z);
    const dWarm = Math.hypot(p.x - options.warmAt.x, p.z - options.warmAt.z);
    light.set([0.5 + 0.75 / (1 + (dLed * dLed) / 400), 0.04 + Math.exp(-(dWarm * dWarm) / options.warmRadius ** 2)], i * 2);
  });
  geometry.setAttribute('aPos', new InstancedBufferAttribute(pos, 3));
  geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 3));
  geometry.setAttribute('aLight', new InstancedBufferAttribute(light, 2));
  const liftAttribute = new InstancedBufferAttribute(lift, 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aLift', liftAttribute);
  geometry.instanceCount = people.length;

  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uSheet: { value: options.sheet },
      uBeat: { value: 0 },
      uEnergy: { value: 1 },
      uLed: options.lights.led,
      uWarm: options.lights.warm,
      uInk: { value: new Color(0x010103) },
      uReady: options.lights.ready,
    },
  });
  // Soft edges from multisampling, without sorting a thousand sprites.
  material.alphaToCoverage = true;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  let lifting = false;

  /** The dance follows the beat in the shader; `liftAt(x, z)` raises people for the pad shockwave. */
  function update(beat: number, liftAt?: (x: number, z: number) => number, energy = 1) {
    material.uniforms.uBeat.value = beat;
    material.uniforms.uEnergy.value = energy;
    if (!liftAt && !lifting) return;
    people.forEach((p, i) => {
      lift[i] = liftAt && p.base === 0 ? liftAt(p.x, p.z) : 0;
    });
    liftAttribute.needsUpdate = true;
    lifting = !!liftAt;
  }

  return { mesh, update, count: people.length };
}
