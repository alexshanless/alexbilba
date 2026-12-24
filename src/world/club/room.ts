import { Color, ShaderMaterial, type Texture, Vector2, Vector3 } from 'three';
import baked from './baked.json';

// Materials for the baked room. Each light group in the lightmap is tinted by
// its live light: the LED wall by the average color of its picture, the rig by
// the skin's light, the warm accent by its accent. The floor also mirrors the
// LED wall: an exact planar reflection of one rectangle, blurred with distance
// and broken up by wear, so it costs a few texture reads, not a second render.

export interface RoomLights {
  led: { value: Color };
  rig: { value: Color };
  warm: { value: Color };
  /** 0 to 1: fades the room in once loaded. */
  ready: { value: number };
}

export function roomLights(): RoomLights {
  return { led: { value: new Color() }, rig: { value: new Color() }, warm: { value: new Color() }, ready: { value: 0 } };
}

const scale = baked.lightScale;
/** Exposure for the baked light: the room is dark, its materials darker. */
const GAIN = 22;

const LIGHTMAP_HEAD = /* glsl */ `
  uniform sampler2D uLight;
  uniform vec3 uLed;
  uniform vec3 uRig;
  uniform vec3 uWarm;
  uniform vec3 uScale;
  uniform float uReady;
  varying vec2 vUv;
  vec3 baked() {
    vec3 l = pow(max(texture2D(uLight, vUv).rgb, vec3(1e-6)), vec3(2.2)) * uScale;
    return (l.r * uLed + l.g * uRig + l.b * uWarm) * uReady;
  }`;

const ROOM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const ROOM_FRAGMENT = /* glsl */ `
  ${LIGHTMAP_HEAD}
  void main() {
    gl_FragColor = vec4(baked(), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const FLOOR_FRAGMENT = /* glsl */ `
  ${LIGHTMAP_HEAD}
  uniform sampler2D uLedMap;
  uniform vec3 uLedCenter;
  uniform vec2 uLedSize;
  uniform float uLedLevel;
  varying vec3 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    vec3 base = baked();
    vec3 view = vWorld - cameraPosition;
    // Mirror the view ray in the floor and meet the LED wall's plane.
    vec3 r = vec3(view.x, -view.y, view.z);
    float t = (uLedCenter.z - vWorld.z) / min(r.z, -1e-3);
    vec3 hit = vWorld + r * t;
    vec2 uv = vec2((hit.x - uLedCenter.x) / uLedSize.x + 0.5, (hit.y - uLedCenter.y) / uLedSize.y + 0.5);
    float inside = smoothstep(0.0, 0.04, uv.x) * smoothstep(1.0, 0.96, uv.x) * smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.9, uv.y);
    // Wear: polished paths and dull patches.
    float wear = noise(vWorld.xz * 0.35) * 0.6 + noise(vWorld.xz * 1.7) * 0.4;
    float gloss = smoothstep(0.25, 0.75, wear);
    // Blur grows with the distance from the floor to the wall; streak it vertically like a wet floor.
    float travel = abs(t) * length(r);
    float bias = log2(1.0 + travel * 0.18) + (1.0 - gloss) * 2.5;
    float streak = 0.012 * (1.0 + travel * 0.05);
    vec3 refl = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float o = (float(i) - 2.0) * streak;
      refl += texture2D(uLedMap, uv + vec2(0.0, o), bias).rgb;
    }
    refl /= 5.0;
    float facing = clamp(-normalize(view).y, 0.0, 1.0);
    float fresnel = 0.05 + 0.95 * pow(max(1.0 - facing, 1e-4), 5.0);
    float amount = mix(0.18, 0.55, gloss) * (0.35 + 0.65 * fresnel) * inside * uLedLevel;
    gl_FragColor = vec4(base * mix(1.0, 0.75, gloss) + refl * refl * amount * uReady, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const GLOW_VERTEX = /* glsl */ `
  attribute vec3 color;
  varying vec3 vClass;
  void main() {
    vClass = color;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uRig;
  uniform vec3 uWarm;
  uniform vec3 uWhite;
  uniform float uReady;
  varying vec3 vClass;
  void main() {
    vec3 c = (vClass.r * uRig * 3.0 + vClass.g * uWarm * 6.0 + vClass.b * uWhite * 5.0) * uReady;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function lightUniforms(light: Texture, lights: RoomLights) {
  return {
    uLight: { value: light },
    uLed: lights.led,
    uRig: lights.rig,
    uWarm: lights.warm,
    uReady: lights.ready,
    uScale: { value: new Vector3(scale.led, scale.rig, scale.warm).multiplyScalar(GAIN) },
  };
}

export function roomMaterial(light: Texture, lights: RoomLights) {
  return new ShaderMaterial({ vertexShader: ROOM_VERTEX, fragmentShader: ROOM_FRAGMENT, uniforms: lightUniforms(light, lights) });
}

export function floorMaterial(light: Texture, lights: RoomLights, ledMap: Texture, ledLevel: { value: number }) {
  return new ShaderMaterial({
    vertexShader: FLOOR_VERTEX,
    fragmentShader: FLOOR_FRAGMENT,
    uniforms: {
      ...lightUniforms(light, lights),
      uLedMap: { value: ledMap },
      uLedCenter: { value: new Vector3(...baked.led.center) },
      uLedSize: { value: new Vector2(baked.led.width, baked.led.height) },
      uLedLevel: ledLevel,
    },
  });
}

export function glowMaterial(lights: RoomLights, white: { value: Color }) {
  return new ShaderMaterial({
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    uniforms: { uRig: lights.rig, uWarm: lights.warm, uWhite: white, uReady: lights.ready },
  });
}
