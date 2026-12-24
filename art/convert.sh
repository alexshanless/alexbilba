#!/bin/sh
# Turns the bakes in art/cache into the site's files in public/3d: WebP pictures (phones get
# smaller ones) and quantized models (no decoder needed: the page's CSP allows no WASM).
# Run from the repo root after the Blender scripts: sh art/convert.sh [hall] [club] [crowd]
set -e
C=art/cache
P=public/3d
webp() { cwebp -quiet -q "$3" -alpha_q 100 "$C/$1.png" -o "$P/$1.webp" && cwebp -quiet -q "$3" -alpha_q 100 -resize "$2" 0 "$C/$1.png" -o "$P/$1-phone.webp"; }
quantize() { npx -y @gltf-transform/cli@4 quantize "$P/$1.glb" "$P/$1.glb" --quantize-position 16 --quantize-texcoord 16 --quantize-normal 10 --quantize-color 8 > /dev/null; }
for part in ${*:-hall club crowd}; do
  case $part in
    hall) webp hall-albedo 1024 85; webp hall-normal 1024 80; webp hall-emit 1024 85; quantize hall ;;
    club) webp club-light 1024 94; quantize club ;;
    crowd) webp crowd 2048 85 ;;
  esac
done
ls -l $P
