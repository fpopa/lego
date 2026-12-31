#!/bin/sh
# Turns what film/record.ts recorded into what the film reads: sh prepare.sh <recorded> <Bloodshot folder> <fonts>
# Needs FFmpeg with libx264, and Python 3 with fontTools and brotli. <fonts> holds the site's two WOFF2 files.
set -e
from=$1 to=$2/same_bricks fonts=$3
mkdir -p "$to"
cp "$from"/*.png "$to"/
for reel in "$from"/*-street "$from"/*-whale; do
  name=$(basename "$reel")
  case $name in
    wide-street) size=2080:1080 crop=1920:1080:0:0 long=5 ;;
    tall-street) size=1080:1434 crop=1080:1350:0:0 long=5 ;;
    wide-whale) size=1160:728 crop=1160:728:0:0 long=4.5 ;;
    tall-whale) size=1020:1058 crop=1020:1058:0:0 long=4.5 ;;
  esac
  # As many frames as were recorded, a draft with fewer included. Every one is a key frame: the film asks for them one at a time.
  fps=$(ls "$reel" | awk -v long=$long 'END { print NR / long }')
  ffmpeg -v error -y -framerate "$fps" -i "$reel/%04d.jpg" -vf "scale=$size:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,crop=$crop,format=yuv420p" \
    -c:v libx264 -preset fast -crf 9 -g 1 -threads 3 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv "$to/$name.mp4"
done
python3 -I - "$fonts" "$to" <<'PY'
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
fonts, to = sys.argv[1:]
serif = TTFont(f'{fonts}/young-serif-latin-400-normal.woff2')
serif.flavor = None
serif.save(f'{to}/young-serif.ttf')
sans = instantiateVariableFont(TTFont(f'{fonts}/figtree-latin-wght-normal.woff2'), {'wght': 550})
sans.flavor = None
sans.save(f'{to}/figtree.ttf')
PY
