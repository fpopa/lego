# Attribution

Most of what this project works with was made by others. The code, the designs and the builds here are under the [MIT license](LICENSE), with one exception, named [below](#how-parts-connect-the-ldcad-shadow-library).

The data is not in this repo: `npm run data` and `npm run data:sets` download it to a folder git ignores. The terms were read in the downloaded files themselves on 2026-12-30, except where it says otherwise.

## Part shapes and colors: the LDraw Parts Library

- Creators: the authors of the [LDraw.org](https://www.ldraw.org) Parts Library. Each part file names its own in the `Author` and `!HISTORY` lines.
- Source: https://library.ldraw.org/library/updates/complete.zip
- License: each file states its own in its `!LICENSE` line. In the release of 2026-11 that is, for all 37,515 files read,
  - [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/), or, for 2,004 of them,
  - [Creative Commons Attribution 2.0](https://creativecommons.org/licenses/by/2.0/) and Attribution 4.0 International.
- Changes: the files are used as they come. The program converts them to triangles and edge lines when it runs. LDraw counts such a converted part as a derivative work that needs this attribution. A rendered image, and a model file that only refers to parts, it does not (`CAreadme.txt`). The pictures in this repo are such images, and the build files such models.
- The app sends the converted shapes of the parts in a build to the browser. Its page therefore credits LDraw at the bottom, and under "Credits" names the authors of the parts. Keep that wherever shapes are sent.
- The showcase page (`npm run site`) publishes them too, for the parts in the finished builds. It has the same credits in its viewer, in full on a page of their own that every page links to, and in a `credits.txt` beside each file with shapes. The bottom of every page names LDraw, its license and that the shapes are changed. There the places are also rounded, to 0.02 LDU ([docs/site.md](docs/site.md)).

"LDraw" is a trademark owned and licensed by the Estate of James Jessiman.

## How parts connect: the LDCad Shadow Library

- Creator: Roland Melkert and contributors, named in each file's `!HISTORY` lines.
- Source: https://github.com/RolandMelkert/LDCadShadowLibrary, at the commit named in `src/data/fetch.ts`
- License: [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). Anything published that adapts it must carry the same license.
- Changes: the files are used as they come; the program reads connection points from them when it runs, then adds and removes some.

**One file in this repo adapts it, and is under CC BY-SA 4.0 too, not MIT: [`src/ldraw/own-connections.ts`](src/ldraw/own-connections.ts)**, the points the program adds and removes. Taken over in it, with changes:

| What | From | Changed |
|---|---|---|
| The ends of train tracks (`trackEnd`) | `s/53400s03.dat` and `s/53400s04.dat`, by Roland Melkert | Moved along x |
| The second window of part 73878 | `s/73878s01.dat`, by Philippe Hurbain | Mirrored |

The rest of it was worked out from LDraw's drawings. It is written in the library's notation, with three of its group names (`traintrk`, `win-1-2-2`, `lckHng`), so that the points fit its own, and names by their place the points of the library that it removes.

The showcase page carries none of this library's data and not `own-connections.ts`; a test checks it. It does carry the direction in which each piece of our builds goes on, which the checker works out with their help.

## Sets, their parts and colors: Rebrickable, through rb.db

- Creator of the data: [Rebrickable](https://rebrickable.com) and its contributors, who publish the catalog as [download files](https://rebrickable.com/downloads/).
- Source: [rb.db](https://github.com/ojuuji/rb.db) by Mikalai Ananenka (ojuuji), a SQLite copy of those files that is rebuilt daily. Its code and documentation are under the MIT license.
- Terms of the data: **not read by us.** Rebrickable's site refuses automated readers. Read them before you publish anything made from the data. We credit both, and do not publish the catalog. The showcase page names nineteen sets with their numbers, years and numbers of pieces, and shows one picture of all their pieces together (`PILE` in `site/settings.ts`). It shows no single set, and does not list its pieces: `SET_PAGES` in `site/settings.ts` would, and is off until the terms are read. Its files for the 3D view carry the catalog's numbers of some minifigure parts, as the build files here do.
- Changes: the file is used as it comes; the program adds up inventories and finds the LDraw part of each piece when it runs.
- In this repo: names, numbers and piece counts of the sets that are mentioned, and for some minifigure parts the catalog's number.

## How bricks hold: two papers

The stability rule follows the method, and uses the stud grip and brick weights, of [BrickGPT](https://arxiv.org/abs/2505.05469) (A. Pun and others, 2025) and [StableLego](https://arxiv.org/abs/2402.10711) (R. Liu and others, 2024). No code or data of theirs is used. What we changed is in [docs/checker.md](docs/checker.md).

## Typefaces

- [Young Serif](https://github.com/noirblancrouge/YoungSerif), copyright 2023 The Young Serif Project Authors, and [Figtree](https://github.com/erikdkennedy/figtree), copyright 2022 The Figtree Project Authors.
- License: both the [SIL Open Font License 1.1](https://openfontlicense.org).
- Source: the npm packages `@fontsource/young-serif` and `@fontsource-variable/figtree`, with their license texts. They are used as they come, and served from your own computer; the showcase page carries them and their license texts itself. Some pictures in `docs/images/` show text set in them.

## Programs

`npm install` fetches [three.js](https://threejs.org), [HiGHS](https://highs.dev), [Zod](https://zod.dev) and the tools in `package.json`. They are not in this repo, and each comes with its own license. The showcase page carries three.js and [posthog-js](https://github.com/PostHog/posthog-js) (Apache License 2.0), which counts its visits, with their license texts.

## LEGO

LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this project.
