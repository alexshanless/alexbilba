import { BufferGeometry, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace, type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The club's baked assets (art/blender/bake_club.py, bake_crowd.py): the room
// geometry, its light-group lightmap and the crowd's sprite sheet. Phones get
// half-size pictures. Loaded once per page and shared.

/** A mesh's geometry and where it goes: quantized geometry keeps its scale and offset in the matrix. */
export interface Part {
  geometry: BufferGeometry;
  matrix: Matrix4;
}

export interface ClubAssets {
  /** Lightmapped room, floor split out for its reflections, and unlit glowing parts. */
  room: Part;
  floor: Part;
  glow: Part;
  /** R = LED wall, G = cobalt rig, B = warm accent, each encoded v^(1/2.2). */
  light: Texture;
  /** Eight dances by sixteen frames: R = stage rim, G = warm rim, B = phone screens, A = coverage. */
  crowd: Texture;
}

let loading: Promise<ClubAssets> | null = null;

export function isPhoneDevice() {
  return matchMedia('(max-width: 899px), (pointer: coarse)').matches;
}

function texture(url: string, flipY: boolean): Promise<Texture> {
  return new TextureLoader().loadAsync(url).then((t) => {
    t.flipY = flipY;
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  });
}

export function loadClubAssets(): Promise<ClubAssets> {
  if (loading) return loading;
  const size = isPhoneDevice() ? '-phone' : '';
  const glb = new GLTFLoader().loadAsync('/3d/club.glb').then((gltf) => {
    const parts: Record<string, Part> = {};
    // Baked with the camera looking down Blender's -y: half a turn puts it in club space.
    gltf.scene.rotation.y = Math.PI;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      parts[mesh.name] = { geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() };
    });
    for (const name of ['room', 'floor', 'glow']) if (!parts[name]) throw new Error(`club.glb has no ${name} mesh`);
    return parts;
  });
  loading = Promise.all([glb, texture(`/3d/club-light${size}.webp`, false), texture(`/3d/crowd${size}.webp`, true)]).then(
    ([parts, light, crowd]) => ({ room: parts.room, floor: parts.floor, glow: parts.glow, light, crowd }),
  );
  return loading;
}
