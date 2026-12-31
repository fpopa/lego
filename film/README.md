# The film

A short film without sound that shows the website, Same Bricks: 21 seconds, 60 frames a second, in two shapes from one source: 1920 x 1080, and 1080 x 1350 for phones. It is made with [Bloodshot](https://github.com/anomalyco/bloodshot), whose films are programs. The films themselves, what is recorded for them and the tool are not in this repo.

| File | What is in it |
|---|---|
| `same_bricks.blood` | The film: shots, words, camera. Every time is in the lists at its top |
| `record.ts` | Records the pages of the site, frame by frame, in the Chrome that is installed |
| `clock.ts` | The clock that the recorded pages run on |
| `prepare.sh` | Turns what was recorded, and the site's typefaces, into what the film reads |
| `render.sh` | Renders the film piece by piece, so that it needs less than 700 MB of memory |
| `Dockerfile` | Bloodshot on Linux, with everything it needs, in fixed versions |
| `tool.sh` | Sets that up, and does each step of the film in it |

What worked, what did not, and how to change the film or start another: [LEARNED.md](LEARNED.md).

## Make it again

Needs Docker on a computer with an arm64 processor, such as a Mac with Apple's chip, 1.4 GB of free memory and 5 GB of disk.

1. Write the site and serve it on this computer: `npm run site -- --serve`. Described in `docs/site.md`.
2. Record it: `node film/record.ts --site http://127.0.0.1:4180 --out out/film`. With `--draft` that takes a few minutes and is good enough to judge the film by; without, about a quarter of an hour. `--shape tall` and `--only street` record only a part.
3. Make the film:

   ```sh
   sh film/tool.sh setup              # once: Bloodshot in a container
   sh film/tool.sh prepare            # after every recording
   sh film/tool.sh build              # after every change to same_bricks.blood
   sh film/tool.sh lint wide          # and tall, as all that follow
   sh film/tool.sh stills wide f0,f630
   sh film/tool.sh render wide
   sh film/tool.sh qa wide
   ```

   The films and stills are then in `out/film`. Frame 630 is the picture for the thumbnail.
4. Away with the tool again: `docker rm -f same-bricks-film && docker rmi same-bricks-film`. Everything in it can be made again.

The container gets 4 processors and 700 MB, 1000 while it compiles, opens no port and sees only `out/film`. It stops by itself after four hours.

**Not tried:** other processors, and a Mac by itself. For x86-64, `Dockerfile` needs the other archive of wgpu-native, `wgpu-linux-x86_64-release.zip`, with its checksum. On macOS 15 or later Bloodshot should run without a container, as its `docs/setup.md` says; the commands are those in `tool.sh`.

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

`same_bricks.blood` knows a few measures of the pages: the heights of the pile's section and of the builds, and where the button is that gets clicked. `record.ts` prints them. The pages of the instructions it opens are in the lists `STREET_PAGE` and `WHALE_PAGE`.
