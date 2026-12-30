# The showcase page

```sh
npm run site                # writes site/dist/
npm run site -- --serve     # and shows it, at http://127.0.0.1:4180
```

One page that shows what this project is: the sets it started from, the pile of pieces in them, the finished builds with their instructions in 3D, how it works, what is not proven, and how to use it with other sets. It is static files only. This command puts nothing online.

![On a laptop: the opening, the pieces that the tug takes, a build, the five rules](images/site-laptop.jpg)
![On a phone](images/site-phone.jpg)

## What is in `site/`

| File | What it is |
|---|---|
| `pages.ts` | The pages, from data to HTML, with all of their text |
| `site.css` | What the page has beyond the style of [the home](home.md), which it takes over |
| `export.ts` | Writes the files |
| `pictures.ts` | The pictures: a build in front of all pieces it leaves over, the pile, the sets, builds as they grow |
| `stock.ts` | Which pieces of the pile a build takes |
| `faults/` | Five small builds, each of which breaks one rule. The page quotes what the checker says about them, and the export fails when one no longer breaks its rule |
| `credits.ts` | The attribution that goes with the files |
| `serve.ts` | Hands the files out on this computer as Cloudflare would, for looking at them and for the tests |
| `settings.ts` | The address of the page, and of the code |
| `wrangler.jsonc` | For Cloudflare: static files, without a Worker |

Which sets are shown is in `designs/sets.ts`. The builds are those in `builds/`: a new one appears with the next export, in every place and number on the page, and the largest one opens it. `"website": false` in a build's `about.json` keeps it off the page; it stays in `builds/` and in the app. When a build may not be shown ([home.md](home.md)), the export fails and says why. What judges gave a build is `judged` in its `about.json`; what is said about the whale is text in `pages.ts`.

## Another address

`ADDRESS` in `settings.ts` is used for the canonical links and the picture that is shown when somebody shares the page. With a folder in it, such as `https://example.com/bricks/`, the files go into that folder and all links start with it. The host is in `wrangler.jsonc` too.

## Putting it online

Only when the owner says so. Whoever does it needs to be logged in to Cloudflare:

```sh
npm run site
npx wrangler deploy --config site/wrangler.jsonc
```

## How it works

- **The viewer is the app's own** ([app.md](app.md)). `export.ts` takes `src/app/index.html`, bundles `src/app/main.ts` and marks the page with `data-where="site"`, which turns off what needs a server: there is nobody to tell the step to.
- **Small shapes.** `src/render/compact.ts` rounds places to 0.02 LDU and directions to about half a degree and stores differences, which zip well: about 13 MB for a build become 0.4 to 0.5. The file is zipped already, since Cloudflare does not zip files of its type, and the browser unzips it.
- **3D only when wanted.** The first page and the page of a build have no script at all. The pile lights up by CSS: the picture lies there twice, and an SVG with the outlines of the pieces that a build takes masks the upper one.
- **Nothing from elsewhere.** `_headers` has a Content-Security-Policy that lets a browser load files from the page's own host only. The fonts are among the files.
- **Pictures** are kept in `site-pictures/` in the data folder, which can be deleted at any time. The first export takes about a minute, later ones seconds.
- **The tests** (`test/library/site.test.ts`) export the page with blank pictures, check that every link leads to a file, and open every build in Chrome.
