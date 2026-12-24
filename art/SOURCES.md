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

Then convert the PNGs in `art/cache/` to WebP with `cwebp`, plus `-phone` versions at 1024 px (2048 px for the crowd). Quantize the models without a decoder, since the CSP allows no WASM:

```
npx @gltf-transform/cli@4 quantize public/3d/club.glb public/3d/club.glb \
  --quantize-position 16 --quantize-texcoord 16 --quantize-normal 10 --quantize-color 8
```

Run the same for `hall.glb`. The runtime keeps each node's matrix, which holds the dequantize transform, and hinges the party door on a pivot from `src/world/hall/baked.json`.
