# Attribution

This project does not contain the data below: `npm run data` and `npm run data:sets` download it to a folder git ignores. The terms were read in the downloaded files themselves on 2026-12-30, except where it says otherwise.

## Part shapes and colors: the LDraw Parts Library

- Creators: the authors of the [LDraw.org](https://www.ldraw.org) Parts Library. Each part file names its own in the `Author` and `!HISTORY` lines.
- Source: https://library.ldraw.org/library/updates/complete.zip
- License: each file states its own in its `!LICENSE` line, either
  - [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/), or
  - [Creative Commons Attribution 2.0](https://creativecommons.org/licenses/by/2.0/) and Attribution 4.0 International.
- Changes: the files are used as they come. The program converts them to triangles and edge lines when it runs. LDraw counts such a converted part as a derivative work that needs this attribution, and a rendered image as one that does not (`CAreadme.txt`).
- The app sends the converted shapes of the parts in a build to the browser. Its page therefore credits LDraw at the bottom, and under "Credits" names the authors of the parts. Keep that wherever shapes are sent.
- The showcase page (`npm run site`) publishes them too, for the parts in the finished builds. It has the same credits in its viewer, at the bottom of every page, and in a `credits.txt` beside each file with shapes. There the places are also rounded, to 0.02 LDU ([docs/site.md](docs/site.md)).

"LDraw" is a trademark owned and licensed by the Estate of James Jessiman.

## How parts connect: the LDCad Shadow Library

- Creator: Roland Melkert and contributors, named in each file's `!HISTORY` lines.
- Source: https://github.com/RolandMelkert/LDCadShadowLibrary
- License: [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). Anything published that adapts it must carry the same license.
- Changes: the files are used as they come; the program reads connection points from them when it runs, then adds and removes some (`src/ldraw/own-connections.ts`). What it adds was worked out from LDraw's drawings, in this library's notation and with two of its group names, so that the points fit its own.

The showcase page carries none of this library's data and not `own-connections.ts`; a test checks it. It does carry the direction in which each piece of our builds goes on, which the checker works out with their help.

## Sets, their parts and colors: Rebrickable, through rb.db

- Creator of the data: [Rebrickable](https://rebrickable.com) and its contributors, who publish the catalog as [download files](https://rebrickable.com/downloads/).
- Source: [rb.db](https://github.com/ojuuji/rb.db) by ojuuji, a SQLite copy of those files that is rebuilt daily. Its code and documentation are under the MIT license.
- Terms of the data: **not read by us.** Rebrickable's site refuses automated readers. We credit both, and do not publish the catalog. The showcase page names the sets that its builds are made from, with their numbers, years and numbers of pieces.
- Changes: the file is used as it comes; the program adds up inventories and finds the LDraw part of each piece when it runs.

## How bricks hold: two papers

The stability rule follows the method, and uses the stud grip and brick weights, of [BrickGPT](https://arxiv.org/abs/2505.05469) (A. Pun and others, 2025) and [StableLego](https://arxiv.org/abs/2402.10711) (R. Liu and others, 2024). No code or data of theirs is used. What we changed is in [docs/checker.md](docs/checker.md).

## Typefaces

- [Young Serif](https://github.com/noirblancrouge/YoungSerif), by Bastien Sozeau, and [Figtree](https://github.com/erikdkennedy/figtree), by Erik Kennedy.
- License: both the [SIL Open Font License 1.1](https://openfontlicense.org).
- Source: the npm packages `@fontsource/young-serif` and `@fontsource-variable/figtree`, with their license texts. They are used as they come, and served from this computer; the showcase page carries them and their license texts itself.

## Code

The showcase page carries [three.js](https://threejs.org), under the MIT license, with its license text.

## LEGO

LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this project.
