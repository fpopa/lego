# The home

```sh
npm run app          # prints the address; --open opens the browser
```

## Builds

Every build is a page of its own color, with its story, a large picture and how much of your pieces it takes. "Build it" opens the [instructions](app.md), or goes on at the step where you stopped; "Look around" opens the 3D view. The page of a build has more pictures, its main colors, and which boxes to open: enough to have every piece, without any that can stay closed.

The sets in use are compared with each build whenever a page is opened. Builds that you have every piece for come first, each as a large page. The others wait below in a small list, the one that lacks least first. Each says how many pieces are short and where they are: in a set of yours that is [switched off](#your-sets), or, if none of those has them, in boxes that the build was made from and you do not have. The page of such a build shows the missing pieces, with the colors in which there are some to spare.

As long as there is no build, the first page says so.

"Dismiss" takes a build off the first page, there or on its own page, and "Undo" puts it back at once. "Dismissed builds", at the bottom of the first page, lists them, with a button to bring each one back. Nothing is deleted, and the step where you stopped is kept.

![A build dismissed, and the list of them, on a laptop and a phone](images/home-dismiss.jpg)

## Your pieces

![Every piece on one table](images/home-pieces.jpg)

Every piece from your sets in use on one table: white, gray and black behind and the colors in front; on a phone the colors are at the top. A tap on a piece brings all of its kind forward, and says how many there are and from which sets; a tap on a color, a kind of piece, or a search does the same for all that fit. The search takes words in any order, sizes in any spelling, and part numbers: `red 2x4`.

What is not on the table is listed below it: pieces that are too large for it, and those we have no shape or color for, which no build uses. Pieces with another print or mold than the picture are counted too, and the page of the piece says so. Builds do not rely on them.

## Your sets

![Sets, out of their boxes](images/home-sets.jpg)

Your sets, each shown as all of its pieces, laid out by color. Type the number on a box to find a set: its picture, name, year and number of pieces are shown before it is added. "1 box" under a set opens the buttons for more boxes, fewer, or removing it, which can be undone.

**"Use its pieces"** is a switch on each set. Off, the set stays on your list, but its pieces count nowhere: not under "Pieces", not for any build, and not in `npm run add-build` or `npm run inventory -- --mine`. Use it for a set that is to stay whole.

After each change a note says what it did: "You can now build The Seam", "You can no longer build ...", or "No new builds yet". A new set gives pieces, not designs. The app compares your pieces with the builds it has; a new one is designed by an AI agent in this repo, and [make-your-own.md](make-your-own.md) says how.

Any set in the catalog can be added. Pieces for which there is no shape or no color are not in the picture, and the page says how many that are.

## Where the list is

In `~/.brick-builds/sets.json`, on this computer and outside the repo. `BRICK_SETS_FILE` names another file, for a trial.

```jsonc
{ "version": 1, "sets": [
  { "set": "60411-1", "boxes": 2 },
  { "set": "10281-1", "boxes": 1, "use": false }   // switched off; without "use" a set is in use
] }
```

Every device that opens the app sees the same list and the same switches. A version of the app from before the switches refuses a file with `use` in it, and leaves it as it is.

A file that cannot be read is never taken for an empty list: the page says what is wrong with it, and nothing is written.

## Adding a build

```sh
npm run add-build -- designs/whale.json --name whale            # writes builds/whale/
npm run add-build -- designs/whale.json --name whale --preview  # writes out/builds/whale/ instead
npm run app -- --builds out/builds                                    # to look at a preview
```

It checks all five rules of the [checker](checker.md), with your sets in use as the inventory, and writes nothing unless each one passes. A preview is written in any case, but the home shows it only when they pass. In the folder are

| File | What it is |
|---|---|
| `build.json` | A copy of the build file, byte for byte |
| `about.json` | What its designer says about it. Taken from the preview, or made, when it is missing; then yours to edit |
| `cover.jpg`, `picture-1.jpg`, ... | 2000 x 1500, on the color of the page |
| `report.json` | The verdict of each rule, the day, the SHA-256 of the build file, and `sets`: boxes of yours that together have every piece, for those who have others. Without `sets`, as in reports from before it was kept, the build is shown all the same; only sets of yours that are switched off can then be named for missing pieces |

`about.json`:

```jsonc
{
  "story": "The whale that once sank ships now carries a lighthouse on its back.",  // one or two sentences
  "short": "A whale carries a lighthouse on its back.",  // optional: what it is, in one sentence of 90 letters at most, for the list on the showcase page. Without it, the first sentence of the story
  "page": "#7cc0c4",                           // the color of its pages; too dark for the text is refused
  "side": { "angle": 35, "height": 18 },       // of the main picture: degrees around from the front, and up
  "pictures": [{                               // up to 12 more; may be empty
    "side": { "angle": 30, "height": 48 },
    "caption": "Lift the island off: the keepers live in the belly.",
    "leaveOut": ["island"]                     // optional: ids of sub-assemblies, to look inside
  }],
  "techniques": ["The tail is built sideways."],  // optional, three at most
  "afterwards": "Turn the lamp.",                 // optional: what to do with it when it is built
  "judged": 3.94,                                 // optional: the average that judges gave it, of 5. Kept for the record: neither the app nor the showcase page says it
  "changedSinceJudged": true,                     // optional, with "judged": changed after that score, and not judged again
  "website": false                                // optional: keeps it off the showcase page. It stays here and in the app
}
```

After a change of the color or a side, run the command again for new pictures; until then the build is not shown. Words can change at any time.

## Which builds may appear

`src/home/shelf.ts` decides it. A build is shown only when

- its report has the SHA-256 of exactly that build file,
- each of the five rules says "pass" in it: "unknown" is not a pass, and neither is a missing rule or a missing report, and
- its `about.json` is right and its pictures were taken from it.

What is kept back is named in the terminal, with the reason.

That a build can be built does not make it good: whoever opens the app keeps or dismisses it. Having it judged beside official sets ([how](make-your-own.md#5-have-it-judged)) helps the design, and is not a condition.

## How it works

- `src/server/home.ts` answers with whole pages, made by `builds-page.ts`, `pieces-page.ts` and `sets-page.ts` in `src/home/`. A change is a form that is sent and answered with the list. `src/app/home.ts` does the same without a reload, so the place on the page and the keyboard stay; without script everything still works.
- It runs on this computer only, and takes changes only from its own pages.
- `src/home/pictures.ts` takes the pictures, with the installed Chrome, when they are first needed: the tables of pieces one after the other, about a second for a set and six to nine for 3,700 pieces, and single pieces forty at a time. They stay in `pictures/` in the data folder, are made again after a new download or a change in the code that draws them, and are deleted when nobody has looked for two weeks. `src/home/layout.ts` puts the pieces in rows.
- `src/home/table.ts` works out where each piece is in the picture of all of them, as outlines in an SVG over it. They find what was tapped, and cut the holes in the veil over the rest.
- The pictures stand on the page without an edge: `page` in a `PictureRequest` gives them exactly the page's color, and lets shadows end before the picture does.
- The step where you stopped in each build is in `places.json`, beside the list of sets.
- The dismissed builds are in `dismissed.json`, beside the list of sets and not in the browser, so every device that opens the app shows the same. Like that list, it is never overwritten when it cannot be read.
- The name is in one place, `NAME` in `shell.ts`.
