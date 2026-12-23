import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, MeshBasicMaterial,
  Quaternion, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The crowd: silhouettes facing the LED wall (-Z), lit only by a rim of light
// from the screen. Seven body variants (build, hair, hats, arms) drawn as one
// instanced mesh each, scattered in uneven groups. Nobody stands right in front
// of a camera spot, so the nearest figures never fill the frame.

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

interface Dancer {
  x: number;
  z: number;
  base: number;
  /** Width and height scale: build and height vary person to person. */
  sx: number;
  sy: number;
  yaw: number;
  lean: number;
  /** Beat offset: a little early or late. */
  off: number;
  bob: number;
  sway: number;
}

type Shape = (geometries: BufferGeometry[]) => void;

const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const tilt = (x: number, y: number, z: number, rx: number, rz: number) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, 0, rz)), new Vector3(1, 1, 1));

function torso(radius: number, shoulders: number): BufferGeometry[] {
  return [
    new CapsuleGeometry(radius, 0.72, 4, 12).applyMatrix4(at(0, 0.72, 0)),
    new CapsuleGeometry(0.15, shoulders, 3, 8).applyMatrix4(tilt(0, 1.27, 0, 0, Math.PI / 2)),
  ];
}

const head = (y = 1.6, z = 0, r = 0.17) => new SphereGeometry(r, 14, 10).applyMatrix4(at(0, y, z));
/** A capsule from one point to another. */
function limb(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) {
  const from = new Vector3(ax, ay, az);
  const dir = new Vector3(bx - ax, by - ay, bz - az);
  const len = dir.length();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  return new CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 3, 6).applyMatrix4(
    new Matrix4().compose(from.addScaledVector(dir, len / 2), q, new Vector3(1, 1, 1)),
  );
}
/** Upper arm out to the elbow, forearm up, a fist on top. `reach` 0 is a bent arm, 1 is high. */
const armUp = (side: number, reach = 0.5) => {
  const ex = side * (0.6 - 0.1 * reach);
  const ey = 1.52 + 0.14 * reach;
  const hx = side * (0.5 - 0.06 * reach);
  const hy = 1.9 + 0.18 * reach;
  return [
    limb(side * 0.33, 1.3, 0, ex, ey, 0.02, 0.07),
    limb(ex, ey, 0.02, hx, hy, -0.04, 0.062),
    new SphereGeometry(0.08, 8, 6).applyMatrix4(at(hx, hy + 0.04, -0.04)),
  ];
};
const armDown = (side: number) => new CapsuleGeometry(0.06, 0.62, 3, 6).applyMatrix4(tilt(side * 0.36, 0.95, 0, 0, side * 0.08));

/** Body variants. People face -Z, so "forward" is -Z and hair hangs toward +Z. */
const VARIANTS: Shape[] = [
  // Plain.
  (g) => g.push(...torso(0.26, 0.4), head()),
  // Broad, with a cap and its brim.
  (g) => g.push(
    ...torso(0.31, 0.5), head(1.62),
    new SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(at(0, 1.68, 0)),
    new BoxGeometry(0.26, 0.03, 0.2).applyMatrix4(at(0, 1.69, -0.16)),
  ),
  // Slim, long hair down the back.
  (g) => g.push(...torso(0.22, 0.34), head(1.6, 0, 0.165), new CapsuleGeometry(0.17, 0.34, 3, 10).applyMatrix4(at(0, 1.5, 0.05))),
  // Both arms up.
  (g) => g.push(...torso(0.25, 0.4), head(), ...armUp(-1, 0.7), ...armUp(1, 0.4)),
  // One fist up, the other arm down.
  (g) => g.push(...torso(0.27, 0.42), head(), ...armUp(1, 1), armDown(-1)),
  // Hair in a bun, hands up at the chest.
  (g) => g.push(
    ...torso(0.24, 0.38), head(), new SphereGeometry(0.09, 10, 8).applyMatrix4(at(0, 1.78, 0.08)),
    new CapsuleGeometry(0.055, 0.32, 3, 6).applyMatrix4(tilt(-0.22, 1.2, -0.16, Math.PI / 2.4, 0)),
    new CapsuleGeometry(0.055, 0.32, 3, 6).applyMatrix4(tilt(0.22, 1.2, -0.16, Math.PI / 2.4, 0)),
  ),
  // Beanie, head a little forward.
  (g) => g.push(
    ...torso(0.28, 0.44), head(1.57, -0.05),
    new SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(new Matrix4().makeScale(1, 1.25, 1).premultiply(at(0, 1.63, -0.05))),
  ),
];

/** Variant weights: mostly plain bodies, a few raised arms. */
const WEIGHTS = [0.24, 0.13, 0.15, 0.11, 0.12, 0.12, 0.13];

function gaussian(random: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-6, random()))) * Math.cos(2 * Math.PI * random());
}

export function buildCrowd(
  area: CrowdArea,
  spots: CameraSpot[],
  random: () => number,
  paint: (geometry: BufferGeometry) => BufferGeometry,
  dj: { x: number; z: number; base: number },
) {
  const dancers: Dancer[][] = VARIANTS.map(() => []);
  const placed: { x: number; z: number }[] = [];

  /** Nobody near a camera spot or in the first few metres of its view, and an aisle from the door. */
  function clear(x: number, z: number) {
    if (Math.abs(x) < 1.3 && z > -9.6) return false;
    for (const spot of spots) {
      const dx = x - spot.position.x;
      const dz = z - spot.position.z;
      if (Math.hypot(dx, dz) < 2) return false;
      const fx = spot.focus.x - spot.position.x;
      const fz = spot.focus.z - spot.position.z;
      const len = Math.hypot(fx, fz) || 1;
      const along = (dx * fx + dz * fz) / len;
      const side = Math.abs(dx * fz - dz * fx) / len;
      if (along > 0 && along < 4 && side < 0.7 + along * 0.45) return false;
    }
    return true;
  }

  function add(x: number, z: number, spacing: number) {
    if (x < area.xMin || x > area.xMax || z < area.zMin || z > area.zMax || !clear(x, z)) return;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < spacing)) return;
    placed.push({ x, z });
    let pick = random();
    let variant = 0;
    while (variant < WEIGHTS.length - 1 && pick > WEIGHTS[variant]) pick -= WEIGHTS[variant++];
    const build = 0.9 + random() * 0.25;
    dancers[variant].push({
      x, z, base: 0,
      sx: build,
      sy: 0.86 + random() * 0.28,
      yaw: (random() - 0.5) * 0.9,
      lean: (random() - 0.5) * 0.12,
      off: (random() - 0.5) * 0.14,
      bob: 0.035 + random() * 0.035,
      sway: 0.02 + random() * 0.05,
    });
  }

  // Uneven groups, denser toward the stage, then a few people on their own.
  const depth = area.zMax - area.zMin;
  for (let c = 0; c < 30; c++) {
    const cx = area.xMin + random() * (area.xMax - area.xMin);
    const cz = area.zMin + depth * random() ** 1.7;
    const size = 2 + Math.floor(random() * 7);
    const spread = 0.45 + random() * 0.7;
    for (let k = 0; k < size; k++) add(cx + gaussian(random) * spread, cz + gaussian(random) * spread * 0.8, 0.55 + random() * 0.15);
  }
  for (let k = 0; k < 24; k++) add(area.xMin + random() * (area.xMax - area.xMin), area.zMin + random() * depth, 0.9);
  // The DJ, on the stage behind the booth.
  dancers[0].push({ x: dj.x, z: dj.z, base: dj.base, sx: 1.05, sy: 1.04, yaw: 0, lean: 0.05, off: 0.02, bob: 0.04, sway: 0.03 });

  const meshes = VARIANTS.map((shape, i) => {
    const parts: BufferGeometry[] = [];
    shape(parts);
    const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
    parts.forEach((g) => g.dispose());
    const mesh = new InstancedMesh(paint(merged), new MeshBasicMaterial({ vertexColors: true }), Math.max(1, dancers[i].length));
    mesh.count = dancers[i].length;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    return mesh;
  });

  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const v = new Vector3();
  const s = new Vector3();

  /**
   * A knee dip on each beat, each person a little early or late, and a slow sway.
   * `lift(x, z)` adds height on top of the dance, for the pad shockwave.
   * `energy` above 1 (the Contact stop) dances harder: deeper dips, wider sway,
   * and every third person hops on alternate beats.
   */
  function update(beat: number, lift?: (x: number, z: number) => number, energy = 1) {
    const extra = Math.max(0, energy - 1);
    meshes.forEach((mesh, k) => {
      dancers[k].forEach((d, i) => {
        const b = beat + d.off;
        const f = b - Math.floor(b);
        // Shallow, so dark figures against the lit floor do not pulse like a strobe.
        const dip = -d.bob * energy * Math.exp(-f * 4.2) * d.sy;
        e.set(d.lean, d.yaw, d.sway * energy * Math.sin((b / 2) * Math.PI));
        let up = lift && d.base === 0 ? lift(d.x, d.z) : 0;
        if (extra > 0 && d.base === 0 && i % 3 === 0 && (Math.floor(b) + i) % 2 === 0) up += extra * 0.16 * Math.sin(Math.PI * f);
        m.compose(v.set(d.x, d.base + dip + up, d.z), q.setFromEuler(e), s.set(d.sx, d.sy, d.sx));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  return { meshes, update, count: placed.length + 1 };
}
