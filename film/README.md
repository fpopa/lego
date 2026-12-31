# The film

A short film that shows the website: 21 seconds, 60 frames a second, in two shapes from one source: 1920 x 1080, and 1080 x 1350 for phones. It is made with [Bloodshot](https://github.com/anomalyco/bloodshot), whose films are programs. The films themselves, what is recorded for them and the tool are not in this repo.

| File | What is in it |
|---|---|
| `on_hand.blood` | The film: shots, words, camera, sound. Every time is in the lists at its top |
| `record.ts` | Records the pages of the site, frame by frame, in the Chrome that is installed |
| `clock.ts` | The clock that the recorded pages run on |
| `prepare.sh` | Turns what was recorded, and the site's typefaces, into what the film reads |
| `render.sh` | Renders the film piece by piece, so that it needs less than 700 MB of memory |

## Make it again

1. Write the site and serve it on this computer: `npm run site -- --serve`. Described in `docs/site.md`.
2. Record it: `node film/record.ts --site http://127.0.0.1:4180 --out out/film`. With `--draft` that takes a few minutes and is good enough to judge the film by; without, about a quarter of an hour. `--shape tall` and `--only street` record only a part.
3. Get Bloodshot 0.1.1 as source, and build its tools as it says. On a Mac it needs macOS 15. On Linux it needs clang 21, FFmpeg and wgpu-native.
4. In Bloodshot's folder, with `<repo>` for this one:

   ```sh
   mkdir fonts && cp <repo>/node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2 <repo>/node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2 fonts
   sh <repo>/film/prepare.sh <repo>/out/film . fonts
   cp <repo>/film/on_hand.blood src/examples/flagship/
   ./scripts/bloodshot build on_hand
   SHAPE=wide ./target/on_hand --lint --size 1920x1080
   sh <repo>/film/render.sh wide 8 on-hand-wide.mp4
   sh <repo>/film/render.sh tall 8 on-hand-tall.mp4
   ```

   To build it, the compiler needs about 1 GB of memory. One picture, such as for the thumbnail: `SHAPE=wide ./target/on_hand --stills <folder> --at f0,f560 --size 1920x1080`.

**Another sound** needs no new recording and no new pictures. The sound is a file of its own, `target/on_hand-<shape>.wav`, and so is the picture, `target/on_hand-<shape>-picture.mp4`. The last command in `render.sh` puts the two together.

**No flashing.** Rows of small pieces and lines of text that race over the screen flash, which is unpleasant, and a risk for some people. Bloodshot's `qa` finds it. That is why the camera goes back so slowly, why the builds come by cuts and not by a scroll, and why the whale turns only part of the way around. In the tall film qa still warns of a small patch during that turn, less than half as large as what it would refuse. Run it again after every change to a move, and at 60 frames a second: a draft hides some of it.

## What is not literally the site

Everything seen is a recording of the site, but for the film's own words, the pointer, and the plain ground around the pages.

- **Steps.** The street jumps between a dozen of its 166 steps, and says the number of each. Pieces arrive faster than on the site, there and in the whale's steps, and between the street's steps the camera does not travel but is there at once.
- **The street** is shown without the viewer's buttons and its box of parts, which the whale has.
- **Pictures.** The viewer draws roughly while something moves, and well when it rests. Here every frame is a good one: `clock.ts` says how.
- **The pile** is drawn larger than the site has it, by the same code, because the film comes closer.
- **The nine builds** in the tall film are in two columns, as on a tablet. A phone shows one at a time.
- **The pointer** is drawn by the film. What it clicks on is really clicked, but for the choice of a build over the pile: there the film goes from one picture of the page to the other.

## When the site changes

`on_hand.blood` knows a few measures of the pages: the heights of the pile's section and of the builds, and where the button is that gets clicked. `record.ts` prints them. The pages of the instructions it opens are in the lists `STREET_PAGE` and `WHALE_PAGE`.
