import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, HemisphereLight,
  LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, Object3D, type PerspectiveCamera, PointLight,
  Points, Ray, SRGBColorSpace, ShaderMaterial, SpotLight, type Texture, TextureLoader, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isPhoneDevice } from '../club/assets';
import baked from './baked.json';

// The hallway behind the club's back wall (art/blender/bake_hall.py): worn
// plaster, posters, two doors. Its surfaces are baked; its light is live: a
// flashlight held at the hip, aimed where the pointer is, throwing real
// shadows, a beam through dust, and the cobalt glow leaking from the party
// door. The party door swings open into the club.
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

export function hallCamera(phone: boolean) {
  return phone
    ? { position: new Vector3(0, 1.5, 7.2), focus: new Vector3(0, 1.05, 0) }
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
  varying float vLit;
  void main() {
    float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vLit;
    gl_FragColor = vec4(uColor * min(a, 0.5) * 0.3, 1.0);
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
  const underDoor = new PointLight(new Color('#4a63ff'), 0.9, 3.5, 2);
  underDoor.position.set(px, 0.05, 0.35);
  // Not black: the eye adapts. A faint wash so the corridor's shape reads outside the beam.
  const ambient = new HemisphereLight(new Color('#3a2a36'), new Color('#0a0608'), 0.05);
  group.add(torch, spill, aimAt, doorGlow, underDoor, ambient);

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
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const dust = new Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  group.add(beam, dust);

  // ---- the baked corridor and the party door ----
  /** The party door turns on this pivot at its hinge. */
  let leaf: Group | null = null;
  let leafMaterial: MeshStandardMaterial | null = null;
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
      // Roughness is baked into the albedo's alpha.
      m.onBeforeCompile = (shader) => {
        // Never mirror-sharp: small lights would leave pin-point highlights.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = max(roughness * texture2D(roughnessMap, vRoughnessMapUv).a, 0.4);',
        );
      };
      return m;
    };
    gltf.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const isLeaf = mesh.name === 'leaf';
      const m = material(baked.emitScale);
      mesh.material = m;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (isLeaf) {
        leafMaterial = m;
      }
    });
    // Baked looking down Blender's -y: half a turn puts it in club space.
    gltf.scene.rotation.y = Math.PI;
    group.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    // A pivot on the hinge, whatever origin quantizing gave the door's node (scene space is club space turned half round).
    const door = gltf.scene.getObjectByName('leaf');
    if (door) {
      const pivot = new Group();
      pivot.position.set(-baked.hinge[0], baked.hinge[1], -baked.hinge[2]);
      gltf.scene.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(door);
      leaf = pivot;
    }
  });

  const ray = new Ray();
  const hit = new Vector3();
  const torchAt = new Vector3();
  const dir = new Vector3();
  let aimX = 0.5;
  let aimY = 0.45;
  let clock = 0;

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
    /** Points the flashlight at a spot on screen, as fractions of the canvas. */
    aim(x: number, y: number) {
      aimX = x;
      aimY = y;
    },
    /**
     * Per frame: the torch follows the aim from the camera's hip; the door opens
     * by `open` (0 shut, 1 wide); the porthole and sign pulse with the kick.
     */
    update(camera: PerspectiveCamera, dt: number, kick: number, open: number, light = 1) {
      clock += Math.max(0, dt);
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
      if (leaf) (leaf as Group).rotation.y = -1.75 * open;
      if (leafMaterial) (leafMaterial as MeshStandardMaterial).emissiveIntensity = baked.emitScale * (0.22 + 0.14 * kick + 0.5 * open);
      doorGlow.intensity = 1.2 * (0.8 + 0.5 * kick) + 6 * open;
      underDoor.intensity = 0.9 * (0.75 + 0.6 * kick) * (1 - open);
    },
    /** The doors' corners in group space, for placing their buttons on screen. */
    doors: {
      party: baked.party.map((p) => new Vector3(...(p as [number, number, number]))),
      simple: baked.simple.map((p) => new Vector3(...(p as [number, number, number]))),
    },
    dispose() {
      group.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose();
        (mesh.material as MeshStandardMaterial | undefined)?.dispose?.();
      });
      torch.shadow.map?.dispose();
    },
  };
}

export type Hall = ReturnType<typeof createHall>;
