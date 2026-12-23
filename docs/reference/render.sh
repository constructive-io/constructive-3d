#!/bin/sh
# The reference pictures: one from each camera of street.c3d, into a folder named for the commit they were drawn from.
# sh docs/reference/render.sh [out-dir] [HH:MM]     (build first: pnpm -r build)
set -e
here=$(cd "$(dirname "$0")" && pwd)
commit=$(git -C "$here" rev-parse --short HEAD)
out=${1:-reference-$commit}
time=${2:-15:30}
scene=$(mktemp "$here/.street-XXXXXX").c3d
sed "s/^world datetime .*/world datetime 2026-06-18T$time:00-07:00/" "$here/street.c3d" > "$scene"
trap 'rm -f "$scene" "${scene%.c3d}"' EXIT
for camera in street sidewalk junction driver over; do
  node "$here/../../packages/cli/dist/cli.js" render "$scene" --frames 1-1 --camera "$camera" --size "${SIZE:-1920x1080}" \
    --gpu --wait 900 ${BROWSER:+--browser "$BROWSER"} --out "$out/$camera"
  mv "$out/$camera/shot-0001.png" "$out/$camera-$commit.png" && rmdir "$out/$camera" 2>/dev/null || true
done
echo "$out"
