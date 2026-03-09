#!/usr/bin/env bash
set -euo pipefail

if ! command -v cwebp >/dev/null 2>&1; then
  echo "cwebp is not installed. Install it (e.g. 'brew install webp') to generate .webp files."
  exit 1
fi

for img in portfolio/print-*.jpg; do
  base=$(basename "$img" .jpg)
  out="archive/webp/${base}.webp"
  cwebp -q 82 "$img" -o "$out"
  echo "Generated $out"
done
