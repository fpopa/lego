# The showcase page

```sh
npm run site                # writes site/dist/
npm run site -- --serve     # and shows it, at http://127.0.0.1:4180
```

It shows what this project is. The first page is short, to be taken in within a minute: the opening, the finished builds, and in a few lines each the sets, how it works, how to use it with other sets, and how to get in touch. The rest is one click away. It is static files only. This command puts nothing online.

| Page | What is on it |
|---|---|
| `/` | Every build with its picture, one sentence and its number of pieces, and the ways to its instructions, its 3D view and its page. About 460 words with nine builds: keep it near that |
| `/builds/<name>/` | The story, more pictures, how it grows, its colors, the boxes to open. `steps` below it is the viewer |
| `/sets/` | A list of the sets, without pictures of them, and all of their pieces on one table, where a build lights up what it takes |
| `/how/` | The five steps in full, the five rules each broken on purpose, a build as it grows |
| `/made/` | How the project was made with Shotcaller: the numbers, one day as two bars, what the agents did and what the owner decided. Only the footer leads to it |
| `/credits/` | The attribution in full, as in `credits.txt`. Every page links to both |

![On a laptop: the opening, the builds, the pieces that the tug takes, the five rules](images/site-laptop.jpg)
![On a phone](images/site-phone.jpg)

With `SET_PAGES = true` in `settings.ts`, which is off now, the sets have switches, and a page each with a picture of every piece.

## What is in `site/`

| File | What it is |
|---|---|
| `pages.ts` | The pages, from data to HTML, with their text. The sentence of a build is `short` in its `about.json` ([home.md](home.md)) |
| `made.ts` | The page `/made/`, with its text. Its times and numbers are the owner's and end when the site was ready: they don't grow with the builds |
| `set-pages.ts` | The page of each set, with `SET_PAGES` |
| `visits.ts` | The script that counts the visits; `posthog.ts` has the key and the address it sends to, and `country.ts` finds the country |
| `worker.ts` | The only code that runs at Cloudflare: it answers `/country` |
| `choose.ts` | The script of the switches, with `SET_PAGES`; `choice.ts` is its arithmetic |
| `sets.ts` | The sets on the page: those of `designs/sets.ts`, and the ones that came later |
| `site.css` | What the page has beyond the style of [the home](home.md), which it takes over |
| `export.ts` | Writes the files |
| `pictures.ts` | The pictures: a build in front of all pieces it leaves over, the pile, builds as they grow, and the sets with `SET_PAGES` |
| `stock.ts` | Which pieces of the pile a build takes |
| `faults/` | Five small builds, each of which breaks one rule. The page quotes what the checker says about them, and the export fails when one no longer breaks its rule |
| `credits.ts` | The attribution that goes with the files |
| `serve.ts` | Hands the files out on this computer as Cloudflare would, for looking at them and for the tests |
| `settings.ts` | The address of the page, and of the code; whether it lists the pieces of the sets, and whether it shows all pieces together; which build comes first below the opening |
| `wrangler.jsonc` | For Cloudflare: static files, and the Worker for `/country` only |

Which sets are shown is in `sets.ts`. A build may use pieces of all of them; when the first ones are enough for it, its page names boxes of those. The builds are those in `builds/`: a new one appears with the next export, in every place and number on the page, and the largest one opens it and comes last below, and `LEAD` in `settings.ts` names the one that comes first there. `"website": false` in a build's `about.json` keeps it off the page; it stays in `builds/` and in the app. When a build may not be shown ([home.md](home.md)), the export fails and says why. The site says that builds are judged and gives no scores: they are in `about.json` (`judged`) and in the docs. It may not suggest that a build reached the level of official sets. The Day Shift is kept off it, because the room for its sky to turn is calculated only ([day-shift.md](day-shift.md)). Nothing on the site may say or suggest that somebody built one with real bricks: nobody has.

## What is counted

[PostHog](https://eu.posthog.com/project/428464) (EU cloud) counts the visits; `visits.ts` sends them. These are all the events:

| Event | When | Its own properties |
|---|---|---|
| `$pageview` | A page is opened, also the steps of a build and the page for an address that does not exist. Going from step to step is not another one | PostHog's own: `$referring_domain` (where from), `utm_source` and the like, `$pathname` |
| `link opened` | A link to the code on GitHub is opened, by click, middle click or keyboard: the repo, the guide, or the messages | `link`: its address, such as `github.com/fpopa/lego` |

PostHog adds the browser, the system, the language, the time zone, the size of the screen and the page's address to each of them.

- No cookies, and nothing stays in the browser, so there is no banner. PostHog tells visitors apart by a hash that changes every day: somebody who comes back tomorrow counts as a new visitor. The project needs "Cookieless server hash mode" switched on, or PostHog drops everything.
- Each event carries the country, as `$geoip_country_code` and `$geoip_country_name`, and nothing finer: no region, no city. PostHog removes the internet address before it could look the country up, so the page asks the site's own `/country`, where `worker.ts` answers with the two letters Cloudflare knows. When the country is unknown or the answer fails, the properties are left out; when it takes longer than a second, the first events go without them.
- `$referring_domain` is known for the first page of a visit only. The pages tell nobody where a reader comes from, not even each other (`Referrer-Policy` in `_headers`), so the later ones say `$direct`.
- Events go out only at the host of `ADDRESS`, never from `npm run site -- --serve` or a test. The tests open the pages as if they were there, and answer in PostHog's place.
- **What it adds:** 1 kB zipped to every page. At the site's own address the browser then fetches PostHog's library, 63 kB zipped, once for all pages. That happens after the page is shown, and it is a file of the site like the others.
- Somebody who leaves before that, or who blocks PostHog, is not counted. Nothing else changes for them.

## Another address

`ADDRESS` in `settings.ts` is used for the canonical links and the picture that is shown when somebody shares the page. With a folder in it, such as `https://example.com/bricks/`, the files go into that folder and all links start with it. The host is in `wrangler.jsonc` too.

## Putting it online

Only when the owner says so.

```sh
npm run site:deploy
```

It writes the files anew and hands them to Cloudflare, with the settings in `site/wrangler.jsonc`: what is in your folder goes online, committed or not. The first time, Cloudflare's program (`wrangler`, which `npx` fetches in the version that `package.json` names) opens the browser for a login. The account has to have the domain, and `lego.filippopa.com` must not have a CNAME record yet: Cloudflare makes its own.

| Command | What it does |
|---|---|
| `npm run site -- --serve` | Shows it on this computer first |
| `npm run site:upload -- --dry-run` | Checks the settings and the files that are there. Needs no login, uploads nothing |
| `npm run site:upload` | Only the second half: uploads what `site/dist/` has |

### From GitHub

`.github/workflows/site.yml` does the same on every push to `main`. It is off, and says so in its log, until the repo has two secrets (Settings, Secrets and variables, Actions):

| Secret | What it is |
|---|---|
| `CLOUDFLARE_API_TOKEN` | A token made from Cloudflare's template "Edit Cloudflare Workers", for this one account and domain only |
| `CLOUDFLARE_ACCOUNT_ID` | The id of the account |

From then on, every merge puts the page online by itself. It has not run yet, and two things are to be seen the first time:

- **The pictures.** It runs on GitHub's Macs, because without a graphics chip one small set takes 50 seconds and the opening more than six minutes, on a fast computer. Whether Chrome can use the chip on GitHub's Macs is not known. If not, it stops there, and the page stays as it was.
- **The token.** Cloudflare's pages do not say whether that template is enough for a domain of its own. Deploy once by hand first, so that the domain is there.

Set the secrets only when the repo is public: Macs are free for public repos, and use up paid minutes for private ones.

## How it works

- **The viewer is the app's own** ([app.md](app.md)). `export.ts` takes `src/app/index.html`, bundles `src/app/main.ts` and marks the page with `data-where="site"`, which turns off what needs a server: there is nobody to tell the step to.
- **Small shapes.** `src/render/compact.ts` rounds places to 0.02 LDU and directions to about half a degree and stores differences, which zip well: about 13 MB for a build become 0.4 to 0.5. The file is zipped already, since Cloudflare does not zip files of its type, and the browser unzips it.
- **3D only when wanted.** No page but the viewer needs a script: the one on all of them only [counts the visits](#what-is-counted). On the pages of the sets a piece is a `<details>`, and a build lights up its pieces by CSS. With `SET_PAGES`, the page of the sets has another of 5 kB, for the switches. The pile lights up by CSS: the picture lies there twice, and an SVG with the outlines of the pieces that a build takes masks the upper one.
- **Switching sets off** happens in the browser, and is kept there in `localStorage`; what is switched is not sent. With the first switch it loads `sets/choice.json`, which has what each set gives and each build needs, and the outlines of all pieces on the table, about 90 kB zipped. The page counts as the checker does: exact pieces apart from the real ones that a build names. A test compares the two for many choices of sets.
- **A page for every set.** Each kind of piece has one picture for all of them, so a second set loads only what is new. "Can use" counts the pieces of one box that a build needs; the same pieces may also come from another set.
- **Without lists of pieces, as it is now.** `SET_PAGES = false` in `settings.ts` leaves out the pages of the sets and the switches, until somebody has read the terms of the catalog ([ATTRIBUTION.md](../ATTRIBUTION.md)). What is left are the sets with their names, numbers, years and numbers of pieces, and the pile; no picture shows a single set. `PILE = false` takes the pile away too: behind the build in the opening, on the first page and on the page of the sets. `true` brings back the switches and the pages described above.
- **Nothing from elsewhere.** `_headers` has a Content-Security-Policy that lets a browser load files from the page's own host only, and send only there and to PostHog. The fonts are among the files.
- **Pictures** are kept in `site-pictures/` in the data folder, which can be deleted at any time. The first export takes about three minutes, later ones seconds.
- **The tests** (`test/browser/site.test.ts` and the files beside it) export the page with blank pictures, check that every link leads to a file, and open every build in Chrome. They also check what is counted, also when the country cannot be had, and that nothing is at another address.
