# What we learned

From making this film in December 2026, for the next change or the next film. What is only a guess says so. How to make the film again is in `README.md`.

## The tool

- **Only Bloodshot's source can make a film.** What it offers ready to run is the viewer. A film is compiled, together with Bloodshot, by its compiler, Blood.
- **On a Mac it needs macOS 15.** On macOS 14 both the viewer and the compiler stop at the start (`Symbol not found: _os_sync_wait_on_address`), and Apple's clang 15 does not know `#embed`. Hence the container.
- **Linux does without a graphics chip:** Mesa draws on the processor. Color tables, adjustment layers and some glow are missing there. This film needs none of them.
- **Traps on arm64 Linux**, all taken care of in `Dockerfile`:
  - Clang 23 stops at warnings about `__builtin_elementwise_*`. Clang 21 does not.
  - Blood picks the newest clang it finds, whatever `CC` says. `BLOOD_CC` decides.
  - The headers of wgpu-native have to be in `/usr/local` too, not only at `WGPU_HOME`.
  - Bloodshot does not look for its compiler where its own installer put it. `BLOOD_BIN` and `BLOOD_STD_STORE` say where.
- **It can be made again exactly.** Set up from nothing with `Dockerfile` and `tool.sh`, and given the same recording, it made the same program and the same two films, to the last byte.
- **Memory is the narrow place.** The compiler alone grew to 845 MB, and was stopped at a limit of 700 MB with every setting we tried: the usual build, one job, less optimizing, the development build. At 1000 MB it works. Rendering fits into 700 MB, in pieces of 200 frames. In one go and with 1 GB, it left the machine only 441 MB for everything else.
- **On a machine that also runs something important**, watch that while you work: a loop that looks every 15 seconds at the free memory and at the other containers, and stops this one when something is off. Ours stopped it once, in that first long render.

| What | Time, on 4 cores of an M1 Pro |
|---|---|
| Image and container, from nothing | a minute and a half, 2 GB |
| Recording in full | 14 minutes: 7 seconds a shape for the still pictures, 2.5 to 4 minutes for each moving part |
| Turning the recording into what the film reads | 23 seconds |
| Compiling | 70 to 90 seconds, after every change |
| Lint, or one still | 1 to 3 seconds |
| Rendering with 8 samples of the shutter | 9 minutes for the tall film, 12 to 17 for the wide one |

## Recording a page

- **Do not film the screen; step a clock.** `clock.ts` replaces the page's clock, so each frame may take as long as it needs, a second or so, and none is dropped.
- **The viewer draws roughly while something moves**, and well once it rests. The clock therefore leaps each time it is read within a frame, and every frame is a good one. If a frame is drawn in which nothing moves, the viewer takes the leap for slowness and draws worse from then on. So `begin()` first finds out what will move.
- Chrome without a window asks pages for less motion. `record.ts` takes that back, or nothing moves.
- One tab for each Chrome: tabs in the background freeze, and the recording waits forever.
- Look at what a step shows before choosing it. The half-built whale looked like an airplane; four steps with its head on look like a whale.

## Flashing

Bloodshot's `qa` counts how often a place turns from light to dark and back. More than 3 times a second on a quarter of a part of the picture fails, from 2 percent on it warns. Small bricks and lines of text that pass by are such flashes. What we measured:

| Move | At most, not always at the same moment | Instead | Then |
|---|---|---|---|
| Camera back from the pile, which travels meanwhile | 10 a second, 82 % | The same move around the middle of the pile, evenly fast (wide); a dissolve (tall) | nothing found |
| Scroll over the builds, tall, 760 pixels in 1.75 s | 9 a second, 67 % | Cuts from row to row | nothing found |
| The same scroll over 474, 330 and 200 pixels | 32 %, 9 %, nothing found | | |
| Camera travels while a house lands | 6 a second, 9 % | Camera there at once | nothing found |
| Whale all the way around in 2 s, tall | 7 a second, 29 % | A quarter of the way | 5 a second, 10 %: a warning |

- **Speed is what counts.** Motion blur did not cure the pile or the scroll. For the whale it took a blur over four frames; we made it turn less instead.
- **A draft hides flashes.** In drafts of 20 frames a second `qa` found nothing in the street and a patch of 3 percent at the whale. At 60 it was 9 and 29. Record the moving parts in full before you believe `qa`.
- **Try a move without compiling:** draw it on a canvas in Chrome, save the frames as PNG files 480 pixels wide, and give the folder to `qa`: `./scripts/bloodshot qa --frames <folder> --fps 60`. That takes seconds. The numbers for the pile and the scroll come from such trials.
- `qa` does not prove that a film is safe. It is the least to ask for.

## Writing the film

- **Stills first.** A storyboard of eight real frames in both shapes, then a rough cut from drafts, then the full recording. Most changes came from the stills, when they cost seconds.
- Frames worth a still: the first (it stands in a feed before the film plays), the last (it stays when the film ends), the middle of every shot, and both sides of every cut.
- Positions are half as large as pixels: the picture is 960 x 540 points. `at` and `px` in the source convert.
- Draw text through a measured `FaceTable`. Otherwise Bloodshot guesses the width of an unknown typeface, and cuts words off with dots. The typeface also has to be in the scene's `fonts`.
- A picture that runs over the edge on purpose needs `place_bleed`, or lint reports each frame. With that and the measured type, 1,167 findings became none.
- The shutter opens 8 times in one frame. A number, a cut or a recorded picture must be the same each time, or two stand on top of each other: `frame_of`.

## LinkedIn and X

Looked up in December 2026. LinkedIn's help page: up to 5 GB, 3 seconds to 15 minutes, 10 to 60 frames a second, shapes from 1:2.4 to 2.4:1. For X the sources differ; the strictest, not X's own, say 512 MB and 2:20 minutes for free accounts. Our files are 17 and 23 MB of H.264 with 60 frames a second, so far below both. Neither has been uploaded yet as this is written.

## Sound

The finished films have none. A first version had: plucked notes and dry clicks of wood, made in Bloodshot itself (`audio.Score`, `audio.sfx.Track`), without samples. The source is still in git, in `click`, `note` and `sound`: `git show 13b9782:film/on_hand.blood`, and `git show 13b9782:film/render.sh` for how it was put under the picture.

- Keep picture and sound apart until the end. Then another sound costs one compile and no rendering.
- It measured -18 LUFS with peaks at -2.2 dBTP; `qa` accepts -24 to -12, and up to -1. Its test for sudden hiss (`hf_floor`) failed. We found no jump in the sound there, and did not find out more.
- Measuring is not listening. A person has to judge it early, before the pictures are cut to it.

## To change something

- **A line of text:** in `same_bricks.blood`, then compile, lint, look at stills of both shapes, render.
- **The name:** `NAME` in `src/home/shell.ts` for the site, and the end card in `same_bricks.blood` (`SameBricks.end`), where a longer name may need another size or a second line. Record only the still pictures again (`--only stills`): the moving parts do not show the name.
- **The times of a shot:** the lists at the top of `same_bricks.blood`. `record.ts` reads them, so record that part again (`--only street`, `--only whale`). If the length of the street, of the whale or of the film changes, change it as well in `prepare.sh` (`long`) and `render.sh` (`frames`).
- **After any change to a move:** `qa`, at 60 frames a second.

## To start a new film

1. Set the tool up and make this film's stills. If they come out, the tool works.
2. Write one sentence that the film says, and at most eight shots, each with one thing that happens. Read Bloodshot's own guides, in its folder `skills/bloodshot/references/`: `direction.md` first, then `footage.md` and `qa.md`.
3. Take stills of the real pages and lay them out as a storyboard, in both shapes. The tall one is a layout of its own, not a crop.
4. Copy `same_bricks.blood` under another name. `tool.sh`, `prepare.sh`, `render.sh` and `record.ts` say `same_bricks` too. Our guess is that the frame around the shots, the text and `frame_of` can stay, and the shots are new.
5. Drafts, a rough cut, and `qa` on it. Then the full recording, `qa` again, and the final render.
