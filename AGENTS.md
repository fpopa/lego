# Working on this repo

TypeScript on Node, run directly (`node src/cli/part.ts`): there is no build step. Pictures need Google Chrome; `CHROME_PATH` names another one, such as Chromium. No paid services, no API keys.

## Set up

```sh
npm install
npm run data
npm run data:sets
```

These fill `data/`, which git ignores: the part library, and the catalog of sets, which is rebuilt daily (`npm run data:sets -- --force` gets the latest). Worktrees can share one download: `export BRICK_DATA_DIR=<folder>`.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Type check and all tests. Must pass before a PR; GitHub runs the same |
| `npm run test:unit` | Only the tests that need no download |
| `npm run app` | Opens the home, with the builds, your pieces and your sets. Described in `docs/home.md` |
| `npm run app -- <build.json>` | Opens the build in the browser, in 3D and step by step. Described in `docs/app.md` |
| `npm run add-build -- <build.json> --name <name>` | Checks a finished build and puts it into the home; `--preview` writes to `out/` only. Described in `docs/home.md` |
| `npm run render -- <build.json>` | A picture in `out/`; `--sheet` for six sides. Called without a file, it lists its options |
| `npm run validate -- <build.json>` | Checks a build file against the format and the part library |
| `npm run design -- designs/<name>.ts` | Runs a design, writes its build file and reports on stock and rules, with the line to mend and what would fit; `--sketch` leaves that out, `--look` adds gaps, plain walls and bare studs to look at, and what lies loose for several steps. Described in `docs/designing.md` |
| `npm run check-build -- <build.json>` | Decides whether the build can really be built: `--rules` for some rules only, `--inventory` for the pieces. Described in `docs/checker.md` |
| `npm run part -- <id>` | A part's size, origin and connection points |
| `npm run inventory -- <set>[:<boxes>]...` | The pieces of the sets you own; `--list` by shape and color, `--mine` for the sets in use in the app. Described in `docs/inventory.md` |
| `npm run site -- --serve` | Writes the showcase page as static files into `site/dist/` and shows it on this computer. Puts nothing online. Described in `docs/site.md` |
| `npm run site:deploy` | Puts the showcase page online. Only when the owner says so |
| `npm run survey` | Counts the connection data over all parts (half a minute) |

## Layout

| Path | What is in it |
|---|---|
| `src/format/build.ts` | The build format: types, validator, `flattenBuild`. Described in `docs/build-format.md` |
| `src/ldraw/` | Reading parts: `library.ts` is the way in (shape, connections, colors by id). `own-connections.ts` holds the points we added, under a license of its own: CC BY-SA 4.0 |
| `src/catalog/` | From set numbers to a list of LDraw parts and colors: `countPieces` in `inventory.ts`. Node only |
| `src/checker/` | Can it be built? One file per rule; `check.ts` is the way in |
| `src/design/` | Placing parts by joining them: `builder.ts`, whole layers of bricks in `courses.ts`, and `live.ts`, which checks each piece as it is placed |
| `designs/` | Designs in code, each with the build file it makes |
| `src/data/` | The download, opening the library from disk, and what is kept there to be quicker the next time: part shapes for the app, answers of the checker |
| `src/home/` | The home: your list of sets, the pages as HTML, pictures of sets, adding a build, and the rule for which builds may appear. Node only. Described in `docs/home.md` |
| `src/render/` | Drawing a build with three.js. `studio.ts` is the way in. Described in `docs/rendering.md` |
| `src/app/` | What runs in the browser: the page of a build (steps, camera, parts box), and the style and small script of the home |
| `src/server/` | Serves the home, or the page of one build, with Vite |
| `src/look/` | What judges keep naming: what is seen from each side (`view.ts`), the measures, the picture that marks them. Also what lies loose while it is built (`loose.ts`). Without a browser. Described in `docs/look.md` |
| `src/headless/` | Running `src/render` in the installed Chrome, and writing PNG files |
| `site/` | The showcase page: `pages.ts` is its text, `export.ts` writes the files, `settings.ts` has its address. Node only, but for the style. Described in `docs/site.md` |
| `film/` | The source of the film that shows the website, made with Bloodshot, and how to make it again. Described in `film/README.md` |
| `src/transform.ts` | Vectors, matrices, placements |
| `src/cli/` | One file per command |
| `test/unit/` | Rules, on small hand-written inputs |
| `test/library/` | The same code on the real part library |
| `test/browser/` | The pages and pictures, in Chrome. They run after the others, and without a Mac's graphics chip one by one |
| `builds/` | The finished builds, one folder each, written by `npm run add-build`. Only `about.json` is edited by hand |
| `examples/` | Build files. Tests check that all are valid |

`src/format`, `src/ldraw`, `src/checker`, `src/design`, `src/look`, `src/render`, `src/app` and `src/transform.ts` must also run in a browser: no `node:` imports there. What touches the disk or starts programs is in `src/data`, `src/catalog`, `src/home`, `src/server`, `src/headless` and `src/cli`.

The app is plain TypeScript and CSS served by Vite, without a framework. The home's lists and forms are HTML made on the server, which works without script; `src/app/home.ts` only spares it the reload.

## Rules

- **Units and axes are LDraw's everywhere:** LDU, and `-y` is up. Convert only at the edge of something that needs it.
- The home's list of sets belongs to the person at this computer, in `~/.brick-builds/`, and so do the dismissed builds and the steps beside it. Tests and trials name another file with `BRICK_SETS_FILE`, so that they never change any of them.
- **Never commit downloaded data**, nor pieces of it as test inputs: write small inputs by hand. Credit every source in `ATTRIBUTION.md`, after reading its terms.
- **Do not fetch from rebrickable.com.** It refuses automated readers.
- After a change in `src/render`, look at the pictures yourself: `npm run render -- examples/cottage.json --sheet`. Tests only show that something was drawn. After a change in `src/app`, `src/home` or `site`, look at what it changes at 1440 x 900 and at 390 x 844: a step and a sub-assembly, the home, or the showcase page.
- No LEGO logo, and nothing that presents this as the LEGO Group's own.
- Fail with a message that names the file or the piece. Data that is missing is reported as missing, never guessed.
- TypeScript that Node can run by itself: no enums, no parameter properties, imports with `.ts`.
- A change to the format changes `docs/build-format.md` in the same PR, and `version` when old files stop being valid.

## Branches and PRs

Work in a worktree beside the repo, `git worktree add ../lego-wt/<branch> -b <branch>`, on a branch named after the issue, such as `lego-2-checker`. Open a PR to `main`; its title starts with the issue, `LEGO-2: ...`. Merge commits, no rebasing of pushed branches. After the merge, remove the worktree and the branch.

No commit message and no PR text carries a link to an agent's session or a personal address. Commits use the no-reply address that is set in the repo's git config (`git config user.email`).
