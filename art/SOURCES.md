# Art sources and licenses

Everything in `public/3d/` is made by the Blender scripts in `art/blender/`. There are no third-party 3D models. The room, the doors, the gear, the truss and the dancers are built from primitives in code.

## Textures: Poly Haven, CC0 1.0

Downloaded at 2k into `art/cache/tex/` (not in git) and baked into the hallway's and club's maps.

| Set | Used for | Page |
|---|---|---|
| red_plaster_weathered | hallway walls and dado | https://polyhaven.com/a/red_plaster_weathered |
| concrete_floor_worn_001 | hallway and club floors | https://polyhaven.com/a/concrete_floor_worn_001 |
| concrete_wall_008 | club walls, hallway ceiling, painted doors | https://polyhaven.com/a/concrete_wall_008 |
| rusty_metal_02 | hallway steel: the party door and its fittings | https://polyhaven.com/a/rusty_metal_02 |

License: CC0 1.0 Universal, https://polyhaven.com/license

## Fonts: SIL Open Font License 1.1

Used for the door signs, which are baked into the hallway texture. The font files live in `reference/fonts/` (not in git), each next to its `*-OFL.txt`.

- Saira, by Omnibus-Type: the "Keep it simple" sign
- Michroma, by Vernon Adams: the "FULL ON PARTY" sign

## Posters: original

`art/posters/*.png` were drawn for this site in code (`posters.cjs`), using no outside images.

## Build

```
Blender -b --factory-startup -P art/blender/bake_club.py
Blender -b --factory-startup -P art/blender/bake_crowd.py
Blender -b --factory-startup -P art/blender/bake_hall.py
```

Then run `sh art/convert.sh` (or `sh art/convert.sh hall club crowd` for some of them). It converts the PNGs in `art/cache/` to WebP with `cwebp`, with `-phone` versions at 1024 px (2048 px for the crowd), and quantizes `club.glb` and `hall.glb` with `npx @gltf-transform/cli@4 quantize` (positions and texcoords 16 bit, normals 10 for the club and 8 for the hall, colors 8). The hall albedo keeps roughness in a lossy alpha (`webp hall … 85 70`). There is no Draco or meshopt, since the CSP allows no WASM. The lightmap is kept at q94 to avoid banding in the dark.

The runtime keeps each node's matrix, which holds the dequantize transform, and hinges both doors, and the simple door's lever, on pivots from `src/world/hall/baked.json` (`hinge`, `simpleHinge`, `spindle`). The bake exports the party door (`leaf`), the simple door with its panel, plate, note and tape (`sleaf`) and the lever as their own meshes.

What else the bakes hold:

- The crowd's eight dance rows each wear their own head: cap, long hair, beanie, ponytail, afro, bun, hood or short hair (`head_shape` in `common.py`).
- The hallway's "Keep it simple" door has a taped paper note that glows a little, so it reads out of the flashlight beam. The "Full on party" door has a black lightbox sign with emissive lettering, so it doesn't wash out in the beam.
- Faces whose material emits get vertex color R = 1 (`emit`, exported as COLOR_0). The runtime multiplies the emission map by it, so texture filtering cannot bleed glow onto the lever or the tape.
- The light switch, its caged lamp, the bulb and the calm room behind the simple door are built at runtime in `src/world/hall/index.ts`, not baked.
- The truss fixtures that throw beams are not baked (`moving` in `src/world/club/baked.json`). The runtime draws their heads and turns them with the beams.

## Hallway stills

`public/hall/{desktop,phone}-{dark,lit}.webp` are frames of the live 3D hallway (q88), shown when there is no WebGL, loading fails or data saver is on. `src/party/stills.json` holds where the doors and switch sit in each frame. Recapture them after any change to the hall bake or camera.
