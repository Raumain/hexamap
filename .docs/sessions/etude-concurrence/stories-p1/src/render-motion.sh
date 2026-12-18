#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../../../../.." && pwd)"
OUT="$ROOT/.docs/sessions/etude-concurrence/stories-p1"
SRC_REL=".docs/sessions/etude-concurrence/stories-p1/src/render-motion.cjs"

echo "== Rendu Chromium (Docker, sans réseau) =="
docker run --rm --network none --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$ROOT":/work -w /work \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  node "$SRC_REL"

echo "== Encodage H.264 + AAC (ffmpeg Docker) =="
docker run --rm --user "$(id -u):$(id -g)" -v "$OUT":/out jrottenberg/ffmpeg:6.1-alpine \
  -y -hide_banner -loglevel error \
  -framerate 30 -i /out/.frames/f%04d.jpg \
  -f lavfi -t 16 -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -profile:v high -level:v 4.0 -pix_fmt yuv420p \
  -preset slow -crf 17 -g 60 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 128k -shortest \
  -video_track_timescale 90000 -movflags +faststart \
  /out/03-le-patrimoine.mp4

rm -rf "$OUT/.frames"

echo "== Terminé =="
ls -lh "$OUT/03-le-patrimoine.mp4" "$OUT/03-le-patrimoine-collecte.png" "$OUT/03-le-patrimoine-collecte.jpg"
