import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide,
  Group, HemisphereLight, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, Object3D, PlaneGeometry,
  type PerspectiveCamera, PointLight, Points, Ray, SRGBColorSpace, ShaderMaterial, SphereGeometry, SpotLight, type Texture,
  TextureLoader, Vector3, type Material,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isPhoneDevice } from '../club/assets';
import baked from './baked.json';

// The hallway behind the club's back wall (art/blender/bake_hall.py): worn
// plaster, posters, two doors. Its surfaces are baked; its light is live: a
// flashlight held at the hip, aimed where the pointer is, throwing real
// shadows, a beam through dust, and the cobalt glow leaking from the party
// door. The party door swings open into the club; the simple door opens on a
// small, calm, brightly lit room. Between the doors, a light switch under its
// own little lamp: flipping it lights the bulb, which flickers once and dies.
//
// Group space is the club's: the corridor runs from the back wall (z = 0)
// toward +z.

const D = baked.size;
/** Flashlight colour: a warm white LED. */
const TORCH = new Color('#ffe2b8');
const DUST = 420;
/** Flashlight and its wide spill, candela. */
const TORCH_CD = 95;
const SPILL_CD = 5;
/** The light switch, between the doors, and the small lamp above it. */
const SWITCH_AT = new Vector3(0, 1.22, 0);
const LAMP_AT = new Vector3(0, 1.6, 0);
/** Halo round the lamp's globe, metres across. */
const HALO_SIZE = 0.36;
/** The lamp over the switch: its steady light. */
const LAMP_CD = 0.5;
const LAMP = new Color('#ffc27a');
/** The bulb's warm light at full power, candela. */
const BULB_CD = 9;
/** Seconds from the flip to the flashlight: the bulb comes on, flickers once, dies. */
export const FLIP_SECONDS = 1.15;
/** Bulb level over the flip, as [seconds, level] steps. */
const FLICKER: [number, number][] = [[0, 0], [0.06, 1], [0.36, 0.12], [0.43, 0.9], [0.5, 0.25], [0.56, 0.75], [0.72, 0], [10, 0]];
/** Behind the simple door: the calm room's light, in light and dark mode. */
const CALM = { light: new Color('#fffaf2'), dark: new Color('#4a4d57') };

export function hallCamera(phone: boolean) {
  return phone
    ? { position: new Vector3(0, 1.42, 5.4), focus: new Vector3(0, 1.5, 0) }
    : { position: new Vector3(-0.25, 1.62, 4.6), focus: new Vector3(0.05, 1.42, 0) };
}

const DUST_VERTEX = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform vec3 uTorch;
  uniform vec3 uDir;
  uniform float uCos;
  varying float vLit;
  void main() {
    vec3 p = position + vec3(
      sin(uTime * 0.11 + aSeed.x * 6.28) * 0.25,
      sin(uTime * 0.07 + aSeed.y * 6.28) * 0.18 - mod(uTime * 0.012 + aSeed.z, 1.0) * 0.3,
      cos(uTime * 0.09 + aSeed.z * 6.28) * 0.25);
    vec3 to = p - uTorch;
    float d = length(to);
    float inside = smoothstep(uCos - 0.03, uCos + 0.02, dot(to / d, uDir));
    // Nothing right at the lens: motes there would be out of focus blobs.
    vLit = inside * smoothstep(0.9, 1.8, d) / (1.0 + d * d * 0.06) * (0.45 + 0.55 * sin(uTime * 0.8 + aSeed.x * 40.0));
    // Upper air only. From eye height, a lit mote below about a metre lands on screen over the
    // glow under the party door, where it read as a blue glint on the floor.
    vLit *= smoothstep(0.75, 1.25, p.y);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(9.0 / -view.z, 1.0, 3.0);
    gl_Position = projectionMatrix * view;
  }`;

const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLevel;
  varying float vLit;
  void main() {
    float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vLit * uLevel;
    gl_FragColor = vec4(uColor * min(a, 0.5) * 0.3, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The pool of light under the party door: x across the door, y away from it. */
const POOL_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = vec2(position.x, position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const POOL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vAt;
  void main() {
    float away = max(vAt.y, 0.0);
    // As wide as the door at the gap, spreading and fading as it goes.
    float half_ = 0.46 + away * 0.3;
    float across = 1.0 - smoothstep(half_ * 0.15, half_, abs(vAt.x));
    float a = uStrength * across * across * exp(-away * 6.0) * smoothstep(0.0, 0.02, away);
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The flashlight's beam in the air: brightest at the lens, soft at the edge. */
const BEAM_VERTEX = /* glsl */ `
  varying float vAlong;
  varying float vFace;
  void main() {
    vAlong = clamp(position.z / 7.0, 0.0, 1.0);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec3 n = normalize(mat3(modelMatrix) * normal);
    vFace = abs(dot(n, normalize(cameraPosition - world.xyz)));
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying float vAlong;
  varying float vFace;
  void main() {
    float a = uStrength * pow(max(vFace, 1e-4), 2.5) * pow(max(1.0 - vAlong, 1e-4), 2.0) * smoothstep(0.0, 0.12, vAlong);
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The lamp's frosted globe: brightest where it faces you. */
const GLOBE_VERTEX = /* glsl */ `
  varying float vFace;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    // Guarded: at the globe's outline the facing term reaches 0, and pow(0, x) or a zero-length normal
    // came out as NaN on some GPUs, which drew single black pixels round the rim.
    vec3 n = mat3(modelMatrix) * normal;
    n *= inversesqrt(max(dot(n, n), 1e-8));
    vec3 v = cameraPosition - world.xyz;
    vFace = clamp(dot(n, v * inversesqrt(max(dot(v, v), 1e-8))), 1e-3, 1.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const GLOBE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vFace;
  void main() {
    vec3 rim = uColor * vec3(0.9, 0.62, 0.36);
    gl_FragColor = vec4(mix(rim * 1.1, uColor * 2.3, pow(clamp(vFace, 1e-3, 1.0), 1.2)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The halo round the lamp: a soft falloff on a camera-facing square. */
const HALO_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = position.xy / ${(HALO_SIZE / 2).toFixed(3)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const HALO_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vAt;
  void main() {
    float d = length(vAt);
    float a = (0.3 * exp(-d * d * 10.0) + 0.07 * exp(-d * d * 3.5)) * smoothstep(1.0, 0.7, d);
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function texture(url: string, srgb: boolean): Promise<Texture> {
  return new TextureLoader().loadAsync(url).then((t) => {
    t.flipY = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  });
}

export function createHall() {
  const group = new Group();
  group.name = 'hall';
  const phone = isPhoneDevice();
  const size = phone ? '-phone' : '';

  // ---- light: the flashlight (with shadows), a wide spill, the party door's cobalt glow ----
  const torch = new SpotLight(TORCH, TORCH_CD, 18, 0.32, 0.6, 2);
  torch.castShadow = true;
  torch.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  torch.shadow.camera.near = 0.1;
  torch.shadow.camera.far = 16;
  torch.shadow.bias = -0.0015;
  torch.shadow.normalBias = 0.045;
  torch.shadow.radius = 3;
  const spill = new SpotLight(TORCH, SPILL_CD, 14, 0.95, 1, 2);
  const aimAt = new Object3D();
  torch.target = aimAt;
  spill.target = aimAt;
  const [px, py, pz] = baked.porthole;
  const doorGlow = new PointLight(new Color('#2f4dff'), 1.2, 6, 2);
  doorGlow.position.set(px, py, pz + 0.4);
  // The light under the party door: a soft pool on the floor, brightest at the gap and fading
  // with distance. A point light this close to the floor leaves a hot spot instead.
  const pool = new Mesh(
    new PlaneGeometry(1.7, 1.5).rotateX(-Math.PI / 2).translate(0, 0, 0.75),
    new ShaderMaterial({
      vertexShader: POOL_VERTEX,
      fragmentShader: POOL_FRAGMENT,
      uniforms: { uColor: { value: new Color('#3f5cff') }, uStrength: { value: 0.35 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  pool.position.set(px, 0.003, 0.02);
  pool.renderOrder = 4;
  // Not black: the eye adapts. A faint wash so the corridor's shape reads outside the beam.
  const ambient = new HemisphereLight(new Color('#3a2a36'), new Color('#0a0608'), 0.05);
  group.add(torch, spill, aimAt, doorGlow, pool, ambient);

  // ---- the torch's beam in the air, and dust ----
  const beamGeometry = new ConeGeometry(Math.tan(0.3) * 7, 7, 96, 1, true).translate(0, -3.5, 0).rotateX(-Math.PI / 2);
  // Tip at the origin, opening toward +z: lookAt points it.
  const beamMaterial = new ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: { uColor: { value: TORCH.clone() }, uStrength: { value: 0.05 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const beam = new Mesh(beamGeometry, beamMaterial);
  beam.frustumCulled = false;
  beam.renderOrder = 5;
  const dustPositions = new Float32Array(DUST * 3);
  const dustSeeds = new Float32Array(DUST * 3);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < DUST; i++) {
    dustPositions.set([(rnd() - 0.5) * (D.width - 0.4), 0.2 + rnd() * (D.height - 0.4), 0.3 + rnd() * (D.length - 1.2)], i * 3);
    dustSeeds.set([rnd(), rnd(), rnd()], i * 3);
  }
  const dustGeometry = new BufferGeometry();
  dustGeometry.setAttribute('position', new BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute('aSeed', new BufferAttribute(dustSeeds, 3));
  const dustMaterial = new ShaderMaterial({
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uTorch: { value: new Vector3() },
      uDir: { value: new Vector3(0, 0, -1) },
      uCos: { value: Math.cos(0.3) },
      uColor: { value: TORCH.clone() },
      uLevel: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const dust = new Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  group.add(beam, dust);

  // ---- the light switch and its caged lamp: modelled and baked in Blender (art/blender/bake_switch.py), lit live ----
  // Steady: nothing here pulses, so nothing nears the bloom threshold and back.
  const switchGroup = new Group();
  switchGroup.position.copy(SWITCH_AT);
  /** The toggle turns on its pivot; filled in once the model is loaded. */
  let toggle: Object3D | null = null;
  const lamp = new PointLight(LAMP, LAMP_CD, 2.6, 2);
  lamp.position.set(LAMP_AT.x, LAMP_AT.y - 0.04, 0.16);
  // The globe: frosted, brightest face on, a little warmer at its rim. Well under the bloom threshold:
  // its glow is the halo below, which is the same on every screen.
  const globeMaterial = new ShaderMaterial({
    vertexShader: GLOBE_VERTEX,
    fragmentShader: GLOBE_FRAGMENT,
    uniforms: { uColor: { value: LAMP.clone() } },
  });
  // The halo round the globe: a soft disc that always faces the camera, small enough to stay off the plate.
  const halo = new Mesh(
    new PlaneGeometry(HALO_SIZE, HALO_SIZE),
    new ShaderMaterial({
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: { uColor: { value: LAMP.clone() } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  halo.position.set(LAMP_AT.x, LAMP_AT.y, 0.09);
  halo.renderOrder = 3;
  group.add(switchGroup, lamp, halo);
  const switchReady = Promise.all([
    new GLTFLoader().loadAsync('/3d/switch.glb'),
    texture('/3d/switch-shade.webp', true),
    texture('/3d/switch-glow.webp', true),
  ]).then(([gltf, shade, glow]) => {
    // Shade: albedo with its occlusion baked in. Glow: the globe's light on the lamp's own metal and on
    // the plate below it, so faces no live light reaches (the toggle's underside) stay warm, not cobalt.
    const part = (roughness: number, metalness: number, fill: number) => new MeshStandardMaterial({
      map: shade, roughness, metalness, emissiveMap: glow, emissive: new Color(1, 0.86, 0.7).multiplyScalar(fill),
    });
    const plastic = part(0.45, 0, 0.16);
    // The toggle stands out into the party door's cobalt light, where the lamp barely reaches its
    // lower faces: a warm fill from its own baked shading keeps them ivory in shadow, not blue.
    const lever = new MeshStandardMaterial({ map: shade, roughness: 0.45, emissiveMap: shade, emissive: new Color(1, 0.8, 0.6).multiplyScalar(0.22) });
    const materials: Record<string, MeshStandardMaterial | ShaderMaterial> = {
      plate: plastic, toggle: lever, screws: part(0.35, 0.85, 0.12), lamp: part(0.5, 0.6, 0.7), globe: globeMaterial,
    };
    gltf.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = materials[mesh.name] ?? plastic;
    });
    toggle = gltf.scene.getObjectByName('toggle') ?? null;
    switchGroup.add(gltf.scene);
  });

  // ---- the bulb: comes on with the switch, flickers once, dies ----
  const [bx, by, bz] = baked.bulb;
  const bulbLight = new PointLight(new Color('#ffd7a0'), 0, 12, 2);
  bulbLight.position.set(bx, by - 0.05, bz);
  const bulbGlow = new Mesh(new SphereGeometry(0.056, 16, 10), new MeshBasicMaterial({ color: new Color('#ffe2b0') }));
  bulbGlow.position.set(bx, by - 0.02, bz);
  bulbGlow.visible = false;
  group.add(bulbLight, bulbGlow);

  // ---- behind the simple door: a small, calm room full of soft light ----
  const [sx0, , ] = baked.simple[0];
  const [sx1, sy1] = baked.simple[1];
  const calmWidth = Math.abs(sx1 - sx0) + 0.6;
  const calmMaterial = new MeshBasicMaterial({ color: CALM.light.clone(), side: BackSide, toneMapped: false });
  const calmRoom = new Mesh(new BoxGeometry(calmWidth, sy1 + 0.5, 2.4), calmMaterial);
  // Its floor sits just above the club floor behind the wall, so none of the club shows through.
  calmRoom.position.set((sx0 + sx1) / 2, (sy1 + 0.5) / 2 + 0.004, -1.22);
  calmRoom.visible = false;
  const calmSpill = new SpotLight(CALM.light, 0, 9, 0.75, 0.9, 2);
  calmSpill.position.set((sx0 + sx1) / 2, 1.9, -0.6);
  calmSpill.target.position.set((sx0 + sx1) / 2 + 0.3, 0, 3);
  group.add(calmRoom, calmSpill, calmSpill.target);

  // ---- the baked corridor and the party door ----
  /** The party door turns on this pivot at its hinge. */
  let leaf: Group | null = null;
  let leafMaterial: MeshStandardMaterial | null = null;
  /** The simple door on its hinge, and its lever on the spindle. */
  let simpleLeaf: Group | null = null;
  let handle: Group | null = null;
  /** The simple door's material: its note glows a little, more once the lights are on. */
  let noteMaterial: MeshStandardMaterial | null = null;
  const ready = Promise.all([
    new GLTFLoader().loadAsync('/3d/hall.glb'),
    texture(`/3d/hall-albedo${size}.webp`, true),
    texture(`/3d/hall-normal${size}.webp`, false),
    texture(`/3d/hall-emit${size}.webp`, true),
  ]).then(([gltf, albedo, normal, emit]) => {
    const material = (emissive: number) => {
      const m = new MeshStandardMaterial({
        map: albedo,
        normalMap: normal,
        roughnessMap: albedo,
        emissiveMap: emit,
        emissive: new Color(1, 1, 1),
        emissiveIntensity: emissive,
        metalness: 0,
      });
      // The bake's vertex colour is an emission mask, not a tint: only faces made to glow may glow.
      m.vertexColors = true;
      // Roughness is baked into the albedo's alpha.
      m.onBeforeCompile = (shader) => {
        // Matte: at the old floor of 0.4 the flashlight, held beside the eye, glazed every face turned
        // toward it, and the dark red door frames and rail read as flat grey bands.
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(roughness * texture2D(roughnessMap, vRoughnessMapUv).a, 0.85);')
          .replace('#include <color_fragment>', '')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.r;');
      };
      return m;
    };
    gltf.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const m = material(baked.emitScale);
      mesh.material = m;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.name === 'leaf') leafMaterial = m;
      if (mesh.name === 'sleaf') noteMaterial = m;
    });
    // Baked looking down Blender's -y: half a turn puts it in club space.
    gltf.scene.rotation.y = Math.PI;
    group.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    // A pivot on the hinge, whatever origin quantizing gave the door's node (scene space is club space turned half round).
    const pivotAt = (at: number[], into: Object3D, part: Object3D | undefined) => {
      if (!part) return null;
      const pivot = new Group();
      pivot.position.set(-at[0], at[1], -at[2]);
      gltf.scene.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(part);
      if (into !== gltf.scene) into.attach(pivot);
      return pivot;
    };
    leaf = pivotAt(baked.hinge, gltf.scene, gltf.scene.getObjectByName('leaf'));
    simpleLeaf = pivotAt(baked.simpleHinge, gltf.scene, gltf.scene.getObjectByName('sleaf'));
    // The lever rides on the door.
    handle = simpleLeaf && pivotAt(baked.spindle, simpleLeaf, gltf.scene.getObjectByName('lever'));
  }).then(() => switchReady);

  const ray = new Ray();
  const hit = new Vector3();
  const torchAt = new Vector3();
  const dir = new Vector3();
  let aimX = 0.5;
  let aimY = 0.45;
  let clock = 0;
  /** What the shadow map last saw: the torch, where it points, the doors and the toggle. */
  const shadowKey = new Float32Array(10).fill(NaN);
  const nextKey = new Float32Array(10);
  /** Seconds since the switch was flipped; -1 before. */
  let flipped = -1;
  let toggleAngle = 0.42;
  /** The simple door: 0 shut, 1 open; and the calm light's mode. */
  let calmOpen = 0;
  let calmLever = 0;
  let calmDark = false;

  function bulbLevel(t: number) {
    for (let i = FLICKER.length - 2; i >= 0; i--) if (t >= FLICKER[i][0]) return FLICKER[i][1];
    return 0;
  }

  /** Where a ray from inside the corridor leaves it: walls, floor, ceiling or the end wall. */
  function exit(r: Ray, out: Vector3) {
    let best = 30;
    const o = r.origin;
    const d = r.direction;
    const planes: [number, number, number][] = [
      [0, -D.width / 2, 0], [0, D.width / 2, 0], [1, 0, 0], [1, D.height, 0], [2, 0, 0], [2, D.length, 0],
    ];
    for (const [axis, value] of planes) {
      const dv = axis === 0 ? d.x : axis === 1 ? d.y : d.z;
      const ov = axis === 0 ? o.x : axis === 1 ? o.y : o.z;
      if (Math.abs(dv) < 1e-5) continue;
      const t = (value - ov) / dv;
      if (t > 0.05 && t < best) best = t;
    }
    return r.at(best, out);
  }

  return {
    group,
    ready,
    /** Flips the switch: the bulb comes on, flickers once and dies, then the flashlight comes on. */
    flip(reduced = false) {
      if (flipped >= 0) return;
      flipped = reduced ? FLIP_SECONDS : 0;
    },
    get flipped() {
      return flipped >= 0;
    },
    /** The simple door: `open` 0 to 1, `lever` 0 to 1, and whether the page beyond is in dark mode. */
    setCalm(open: number, lever: number, dark: boolean) {
      calmOpen = open;
      calmLever = lever;
      if (dark !== calmDark) {
        calmDark = dark;
        calmMaterial.color.copy(dark ? CALM.dark : CALM.light);
        calmSpill.color.copy(calmMaterial.color);
      }
    },
    /** The switch plate's corners in group space, for the button over it. */
    switchCorners: [new Vector3(SWITCH_AT.x - 0.1, SWITCH_AT.y - 0.15, 0.04), new Vector3(SWITCH_AT.x + 0.1, SWITCH_AT.y + 0.15, 0.04)],
    /** Points the flashlight at a spot on screen, as fractions of the canvas. */
    aim(x: number, y: number) {
      aimX = x;
      aimY = y;
    },
    /**
     * Per frame: the torch follows the aim from the camera's hip; the door opens
     * by `open` (0 shut, 1 wide); the porthole and sign pulse with the kick.
     * Returns true when the flashlight's shadows need drawing again (the light or a door moved).
     */
    update(camera: PerspectiveCamera, dt: number, kick: number, open: number, light = 1): boolean {
      clock += Math.max(0, dt);
      // The switch, the bulb and the flashlight.
      let torchLevel = 0;
      let bulb = 0;
      if (flipped >= 0) {
        flipped += Math.max(0, dt);
        bulb = bulbLevel(flipped);
        torchLevel = Math.min(1, Math.max(0, (flipped - FLIP_SECONDS + 0.08) / 0.08));
      }
      toggleAngle += ((flipped >= 0 ? -0.42 : 0.42) - toggleAngle) * Math.min(1, dt > 0 ? dt / 0.03 : 1);
      if (flipped >= 0 && dt === 0) toggleAngle = -0.42;
      if (toggle) (toggle as Object3D).rotation.x = toggleAngle;
      halo.quaternion.copy(camera.quaternion);
      bulbLight.intensity = BULB_CD * bulb;
      bulbGlow.visible = bulb > 0.01;
      (bulbGlow.material as MeshBasicMaterial).color.setRGB(1, 0.89, 0.69).multiplyScalar(0.4 + 2.2 * bulb);
      light *= torchLevel;
      // Before the flip, only the switch, the party door and the light under it show; the note waits for the light.
      if (noteMaterial) (noteMaterial as MeshStandardMaterial).emissiveIntensity = baked.emitScale * (flipped >= 0 ? Math.max(0.15, torchLevel, bulb) : 0.15);
      // The calm room behind the simple door.
      calmRoom.visible = calmOpen > 0;
      calmSpill.intensity = (calmDark ? 9 : 22) * calmOpen * calmOpen;
      if (simpleLeaf) (simpleLeaf as Group).rotation.y = 1.75 * calmOpen;
      if (handle) (handle as Group).rotation.z = -0.75 * calmLever;
      // From the right hip, a little below and in front of the eye.
      torchAt.set(0.42, -0.55, -0.15).applyQuaternion(camera.quaternion).add(camera.position);
      ray.origin.copy(camera.position);
      ray.direction.set(aimX * 2 - 1, 1 - aimY * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      exit(ray, hit);
      torch.intensity = TORCH_CD * light;
      spill.intensity = SPILL_CD * light;
      beamMaterial.uniforms.uStrength.value = 0.01 * light;
      torch.position.copy(torchAt);
      spill.position.copy(torchAt);
      aimAt.position.copy(hit);
      dir.copy(hit).sub(torchAt).normalize();
      beam.position.copy(torchAt);
      beam.lookAt(hit);
      dustMaterial.uniforms.uTime.value = clock;
      dustMaterial.uniforms.uTorch.value.copy(torchAt);
      dustMaterial.uniforms.uDir.value.copy(dir);
      dustMaterial.uniforms.uLevel.value = light;
      if (leaf) (leaf as Group).rotation.y = -1.75 * open;
      if (leafMaterial) (leafMaterial as MeshStandardMaterial).emissiveIntensity = baked.emitScale * (0.22 + 0.14 * kick + 0.5 * open);
      // Steady on the walls (a pulse here moved the whole wall round the switch with the beat); the porthole,
      // the sign and the light under the door keep the beat.
      doorGlow.intensity = 1.2 + 6 * open;
      (pool.material as ShaderMaterial).uniforms.uStrength.value = 0.35 * (0.75 + 0.5 * kick) * (1 - open);
      // Shadows: only the flashlight casts them, so they change only when it, its aim or a door moves.
      // Off (before the switch) it casts nothing that shows.
      nextKey.set([torchAt.x, torchAt.y, torchAt.z, hit.x, hit.y, hit.z, open, calmOpen, calmLever, light > 0 ? toggleAngle : 0]);
      let moved = false;
      for (let i = 0; i < nextKey.length; i++) if (!(Math.abs(nextKey[i] - shadowKey[i]) < 1e-5)) moved = true;
      if (moved) shadowKey.set(nextKey);
      return moved;
    },
    /** The doors' corners in group space, for placing their buttons on screen. */
    doors: {
      party: baked.party.map((p) => new Vector3(...(p as [number, number, number]))),
      simple: baked.simple.map((p) => new Vector3(...(p as [number, number, number]))),
    },
    /** Frees everything the hallway put on the GPU: geometry, materials, their textures, the shadow map. */
    dispose() {
      const textures = new Set<Texture>();
      group.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose();
        for (const material of ([] as Material[]).concat(mesh.material ?? [])) {
          for (const value of Object.values(material)) if ((value as Texture)?.isTexture) textures.add(value as Texture);
          for (const u of Object.values((material as ShaderMaterial).uniforms ?? {})) if ((u.value as Texture)?.isTexture) textures.add(u.value as Texture);
          material.dispose();
        }
      });
      for (const texture of textures) texture.dispose();
      torch.shadow.map?.dispose();
      torch.shadow.map = null;
      group.clear();
    },
  };
}

export type Hall = ReturnType<typeof createHall>;
