#!/usr/bin/env bash
set -euo pipefail

sources=$(cd "${1:?usage: subset.sh <font source folder> <fonttools bin folder>}" && pwd)
bin=$(cd "${2:?usage: subset.sh <font source folder> <fonttools bin folder>}" && pwd)
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export SOURCE_DATE_EPOCH=946684800

"$bin/python" - <<'PY' > "$tmp/unicodes"
from pathlib import Path

files = [Path('src/content/site.ts'), Path('hallway.html')]
for folder in ('party', 'bar', 'toys', 'discs', 'faders', 'pages'):
    files.extend(p for p in (Path('src') / folder).rglob('*')
                 if p.suffix in {'.ts', '.tsx', '.js', '.css', '.html'})
chars = set(range(32, 127))
for path in files:
    chars.update(ord(c) for c in path.read_text(encoding='utf-8') if ord(c) > 127)
print(','.join(f'U+{c:04X}' for c in sorted(chars)))
PY

for weight in 400 600; do
  "$bin/fonttools" varLib.instancer "$sources/saira-Saira[wdth,wght].ttf" \
    wdth=112 wght="$weight" -o "$tmp/saira-$weight.ttf"
done
"$bin/fonttools" varLib.instancer "$sources/doto-Doto[ROND,wght].ttf" \
  wght=900 ROND=0 -o "$tmp/doto-900.ttf"

for face in michroma-400 saira-400 saira-600 doto-900; do
  input="$tmp/$face.ttf"
  if [[ "$face" == michroma-400 ]]; then input="$sources/michroma-Michroma-Regular.ttf"; fi
  "$bin/pyftsubset" "$input" --unicodes-file="$tmp/unicodes" --flavor=woff2 \
    --no-hinting --layout-features=kern --drop-tables+=STAT,gasp \
    --output-file="$tmp/$face.woff2"
done

"$bin/python" scripts/fonts/faces.py "$tmp" > "$tmp/fonts.css"
mkdir -p public/fonts
cp "$tmp"/*.woff2 public/fonts/
cp "$tmp/fonts.css" src/fonts/fonts.css
for family in michroma saira doto; do
  cp "$sources/$family-OFL.txt" "public/fonts/OFL-$family.txt"
done
