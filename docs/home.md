# The home

```sh
npm run app          # prints the address; --open opens the browser
```

![Sets, out of their boxes](images/home-sets.jpg)

Your sets, each shown as all of its pieces, laid out by color. Type the number on a box to find a set: its picture, name, year and number of pieces are shown before it is added. "1 box" under a set opens the buttons for more boxes, fewer, or removing it, which can be undone.

Any set in the catalog can be added. Pieces for which there is no shape or no color are not in the picture, and the page says how many that are.

## Where the list is

In `~/.brick-builds/sets.json`, on this computer and outside the repo. `BRICK_SETS_FILE` names another file, for a trial. A file that cannot be read is never taken for an empty list: the page says what is wrong with it, and nothing is written.

## Which builds may appear

`src/home/shelf.ts` decides it; no page uses it yet. A build is a folder with a `build.json` and a `report.json`, and it is shown only when

- the report has the SHA-256 of exactly that build file, and
- each of the [checker](checker.md)'s five rules says "pass". "Unknown" is not a pass, and neither is a missing rule or a missing report.

What is kept back is listed with the reason.

## How it works

- `src/server/home.ts` answers with whole pages, made by `src/home/pages.ts`. A change is a form that is sent and answered with the list. `src/app/home.ts` does the same without a reload, so the place on the page and the keyboard stay; without script everything still works.
- It runs on this computer only, and takes changes only from its own pages.
- `src/home/set-pictures.ts` takes the pictures of sets, with the installed Chrome, one after the other when they are first needed: about half a second to a second each, up to ten for 10,000 pieces. They stay in `pictures/` in the data folder, are made again after a new download or a change in the code that draws them, and are deleted when nobody has looked for two weeks. `src/home/layout.ts` puts the pieces in rows.
- The pictures stand on the page without an edge: `page` in a `PictureRequest` gives them exactly the page's color, and lets shadows end before the picture does.
- The name is in one place, `NAME` in `pages.ts`.
