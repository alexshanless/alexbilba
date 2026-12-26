#!/bin/sh
# Turns the bakes in art/cache into the site's files in public/3d: WebP pictures (phones get
# smaller ones) and quantized models (no decoder needed: the page's CSP allows no WASM).
# Run from the repo root after the Blender scripts: sh art/convert.sh [hall] [club] [crowd] [switch]
set -e
C=art/cache
P=public/3d
# webp name phone-width quality [alpha-quality]: alpha 100 is lossless (the crowd's coverage needs it);
# the hall's alpha is roughness, which takes lossy compression well and is most of the file otherwise.
webp() { a=${4:-100}; cwebp -quiet -q "$3" -alpha_q "$a" "$C/$1.png" -o "$P/$1.webp" && cwebp -quiet -q "$3" -alpha_q "$a" -resize "$2" 0 "$C/$1.png" -o "$P/$1-phone.webp"; }
# quantize name normal-bits
quantize() { npx -y @gltf-transform/cli@4 quantize "$P/$1.glb" "$P/$1.glb" --quantize-position 16 --quantize-texcoord 16 --quantize-normal "$2" --quantize-color 8 > /dev/null; }
for part in ${*:-hall club crowd switch}; do
  case $part in
    hall) webp hall-albedo 1024 85 70; webp hall-normal 1024 80; webp hall-emit 1024 85; quantize hall 8 ;;
    club) webp club-light 1024 94; quantize club 10 ;;
    crowd) webp crowd 2048 85 ;;
    # The switch and its lamp: one small atlas, the same on phones.
    switch) for f in switch-shade switch-glow; do cwebp -quiet -q 90 "$C/$f.png" -o "$P/$f.webp"; done; quantize switch 8 ;;
  esac
done
ls -l $P
