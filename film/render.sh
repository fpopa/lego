#!/bin/sh
# Renders the film in little memory: sh render.sh <wide|tall> <samples of the shutter> <file.mp4>, in Bloodshot's folder.
# PIECE is how many frames go into one piece, PAUSE the seconds between two, CRF the quality of the file.
# Piece by piece and without loss, then into one file that LinkedIn and X take.
set -e
shape=$1 samples=$2 out=$3
case $shape in wide) size=1920x1080 ;; tall) size=1080x1350 ;; *) echo "wide or tall?" >&2; exit 2 ;; esac
frames=1245 piece=${PIECE:-200} parts=target/same_bricks-$shape-parts
rm -rf "$parts"; mkdir -p "$parts"
from=0
while [ $from -lt $frames ]; do
  to=$((from + piece)); [ $to -le $frames ] || to=$frames
  SHAPE=$shape ./target/same_bricks -o "$parts/$(printf %04d $from).rgb.mov" --size $size --backend ffmpeg --shutter-samples "$samples" --from f$from --to f$to --no-verify > "$parts/$from.log" 2>&1 || { tail -5 "$parts/$from.log" >&2; exit 1; }
  echo "$shape: $to of $frames"
  sleep "${PAUSE:-0}"
  from=$to
done
for part in "$parts"/*.rgb.mov; do echo "file '$(basename "$part")'"; done > "$parts/all.txt"
ffmpeg -v error -y -f concat -i "$parts/all.txt" -an \
  -vf "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p" -r 60 \
  -c:v libx264 -profile:v high -preset slow -crf "${CRF:-15}" -g 60 -threads 3 -x264-params rc-lookahead=20 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart "$out"
rm -rf "$parts"
