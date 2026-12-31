#!/bin/sh
# Bloodshot in a container of its own, and the film in it. Needs Docker, and arm64. Described in film/README.md.
#   sh film/tool.sh setup                     builds the image and makes the container; needs the internet
#   sh film/tool.sh prepare                   takes over what film/record.ts recorded, and the site's typefaces
#   sh film/tool.sh build                     compiles the film
#   sh film/tool.sh lint   <wide|tall>        Bloodshot's own check of every frame, without drawing it
#   sh film/tool.sh stills <wide|tall> f0,f630
#   sh film/tool.sh render <wide|tall>
#   sh film/tool.sh qa     <wide|tall>        looks for flashing in the rendered film
# FILM_WORK is the folder with the recording, where stills and films go too (out/film), FILM_TOOL the name of image and container.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
work=${FILM_WORK:-$repo/out/film}
name=${FILM_TOOL:-same-bricks-film}
fail() { echo "$1" >&2; exit 1; }
inside() { docker start "$name" > /dev/null; docker exec "$name" "$@" < /dev/null; }
limit() { docker update --memory "$1" --memory-swap "$1" "$name" > /dev/null; }
# Otherwise what was interrupted here would go on in there. The next command starts the container again.
trap 'docker stop -t 2 "$name" > /dev/null 2>&1; exit 130' INT TERM
shape=${2:-}
case ${1:-} in lint | stills | render | qa) case $shape in wide) size=1920x1080 ;; tall) size=1080x1350 ;; *) fail 'wide or tall?' ;; esac ;; esac

case ${1:-} in
  setup)
    mkdir -p "$work"
    work=$(cd "$work" && pwd)
    docker build -t "$name" - < "$repo/film/Dockerfile"
    # Four hours, then it stops by itself. The next command starts it again.
    docker run -d --name "$name" --memory 700m --memory-swap 700m --cpus 4 --pids-limit 2048 --security-opt no-new-privileges -v "$work:/work" "$name" sleep 14400
    ;;
  prepare)
    fonts=$(mktemp -d)
    cp "$repo/node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2" "$repo/node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2" "$fonts"
    docker cp "$fonts/." "$name:/fonts"
    rm -r "$fonts"
    docker cp "$repo/film/prepare.sh" "$name:/prepare.sh"
    inside sh /prepare.sh /work /bloodshot /fonts
    ;;
  build)
    # The compiler is stopped at 700 MB, whatever it is set to. So it gets 1000 while it works, if the machine has them to spare.
    free=$(inside awk '/MemAvailable/ { print int($2 / 1024) }' /proc/meminfo)
    [ "$free" -ge 1400 ] || fail "Only $free MB of memory are free. Compiling needs 1000 of them, and what else runs needs some too."
    docker cp "$repo/film/same_bricks.blood" "$name:/bloodshot/src/examples/flagship/same_bricks.blood"
    trap 'limit 700m' EXIT
    limit 1000m
    inside timeout 600 ./scripts/bloodshot build same_bricks
    ;;
  lint) inside env SHAPE="$shape" ./target/same_bricks --lint --size $size ;;
  stills) inside env SHAPE="$shape" ./target/same_bricks --stills "/work/stills-$shape" --at "${3:?which frames, such as f0,f630}" --size $size --shutter-samples 8 ;;
  render)
    docker cp "$repo/film/render.sh" "$name:/render.sh"
    inside env PAUSE="${PAUSE:-0}" sh /render.sh "$shape" 8 "/work/same-bricks-$shape.mp4"
    ;;
  qa)
    inside sh -c "rm -rf /tmp/qa && mkdir /tmp/qa && ffmpeg -v error -xerror -threads 2 -i /work/same-bricks-$shape.mp4 -vf scale=480:-2 -fps_mode passthrough -start_number 0 /tmp/qa/%06d.png"
    inside ./scripts/bloodshot qa --frames /tmp/qa --fps 60
    ;;
  *) sed -n '2,11s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
esac
