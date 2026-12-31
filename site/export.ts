/** Writes the whole site as files that any web server can hand out. Node only. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build as bundle, type Metafile } from 'esbuild';
import { bookletPages } from '../src/app/booklet.ts';
import { DATA_PATH, WAYS_PATH } from '../src/app/data.ts';
import { colorName } from '../src/app/labels.ts';
import { checkBuild } from '../src/checker/check.ts';
import type { RuleName } from '../src/checker/report.ts';
import { describeProblems, readBuild } from '../src/data/build-file.ts';
import { flattenBuild, type PlacedPart } from '../src/format/flatten.ts';
import { picturesOf } from '../src/home/about.ts';
import { html } from '../src/home/html.ts';
import { rankOf, type Laid } from '../src/home/layout.ts';
import { isInUse, type MySet } from '../src/home/my-sets.ts';
import { drawable, TABLES } from '../src/home/pictures.ts';
import { readShelf, SHELF, type ShownBuild } from '../src/home/shelf.ts';
import { Stock } from '../src/home/stock.ts';
import { placesOn } from '../src/home/table.ts';
import type { Library } from '../src/ldraw/library.ts';
import { packSmall } from '../src/render/compact.ts';
import { VIEWS } from '../src/render/views.ts';
import { appData } from '../src/server/app.ts';
import { Ways } from '../src/server/ways.ts';
import { coverOf, type Choice } from './choice.ts';
import { credits } from './credits.ts';
import { madePage } from './made.ts';
import { buildPage, creditsPage, howPage, indexPage, missingPage, numberOf, setsPage, type Fault, type Site, type SiteBuild, type SiteSet } from './pages.ts';
import { SitePictures, WIDTHS } from './pictures.ts';
import { HOST } from './posthog.ts';
import { setPage, setPages } from './set-pages.ts';
import { asHeld, givesOf, needsOf, outlinesOf, taken } from './stock.ts';

const ROOT = resolve(import.meta.dirname, '..');
/** The order on the page: from what anybody asks first to what few think of. */
const FAULTS: readonly RuleName[] = ['inventory', 'collision', 'connection', 'stability', 'order'];
const GROWTH = 6;

export interface ExportOptions {
  /** Emptied first. */
  readonly out: string;
  readonly library: Library;
  readonly catalog: DatabaseSync;
  /** Those that a build is taken from, if they suffice for it. Those that are switched off are not on the page. */
  readonly sets: readonly MySet[];
  /** Added since. */
  readonly later?: readonly MySet[];
  /** Whether to list what is in each set, on pages of their own and for the switches. */
  readonly setPages?: boolean;
  /** Whether to show all pieces together. */
  readonly pile?: boolean;
  readonly repo: string;
  /** With "/" at its end. */
  readonly address: string;
  readonly shelf?: string;
  /** The name of the build that comes first below the opening. */
  readonly lead?: string;
  /** Another source of pictures, for tests. */
  readonly pictures?: Pick<SitePictures, 'opening' | 'share' | 'pile' | 'pileOf' | 'set' | 'pieces' | 'photo' | 'growth' | 'small' | 'shapeOf'>;
  readonly say?: (line: string) => void;
}

export interface Exported {
  /** By path in `out`: how many bytes. */
  readonly files: ReadonlyMap<string, number>;
  /** Every file of ours, or of a package, that a script has something of. */
  readonly inScripts: Readonly<Record<'viewer' | 'choose' | 'visits', readonly string[]>>;
}

export async function exportSite({ out, library, catalog, sets: allFirst, later: allLater = [], setPages: withPages = true, pile: withPile = true, repo, address, shelf = SHELF, lead, say = () => {}, ...options }: ExportOptions): Promise<Exported> {
  const root = rootOf(address);
  if (withPages && !withPile) throw new Error('The switches of the sets work on the table of all pieces: SET_PAGES needs PILE');
  const [first, later] = [allFirst.filter(isInUse), allLater.filter(isInUse)];
  const sets = [...first, ...later];
  const stock = new Stock(library, catalog);
  const pictures = options.pictures ?? new SitePictures(library, stock, sets);
  const builds = buildsFor(shelf, library);
  if (lead !== undefined && !builds.some((b) => b.name === lead)) throw new Error(`The build that is to come first is not on the page: ${lead}`);

  rmSync(out, { recursive: true, force: true });
  const files = new Map<string, number>();
  const write = (path: string, content: string | Uint8Array): void => {
    const at = join(root.slice(1), path);
    const file = join(out, at);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    files.set(at, Buffer.byteLength(content));
  };
  const writePicture = (name: string, widths: readonly number[], sizes: readonly Uint8Array[]): void => widths.forEach((w, i) => write(`pictures/${name}-${w}.webp`, sizes[i]!));

  say('Scripts and styles');
  const { viewer, viewerStyle, style, choose, visits, inScripts } = await assets({ root, address, repo }, write, withPages);

  say('Pictures of the opening and the pieces');
  const [opening] = builds as [ShownBuild];
  writePicture('opening', WIDTHS.opening, await pictures.opening(opening, false, withPile));
  writePicture('opening-tall', WIDTHS.openingTall, await pictures.opening(opening, true, withPile));
  write('pictures/share.jpg', await pictures.share(opening, withPile));
  if (withPile) {
    writePicture('pile', WIDTHS.pile, await pictures.pileOf(false));
    writePicture('pile-tall', WIDTHS.pileTall, await pictures.pileOf(true));
  }
  const pile = pictures.pile();
  const { lines, pieces } = stock.all(sets);
  const onTable = (['wide', 'tall'] as const).map((shape) => ({ shape, outlines: outlinesOf(pile, placesOn(pile, TABLES[shape], library, (part) => pictures.shapeOf(part)), TABLES[shape]) }));
  const onPage: SiteSet[] = [];
  // Chrome takes a while to start for each, so a few are made side by side.
  if (withPages) await inParallel(sets, 3, async ({ set }) => writePicture(`set-${set}`, WIDTHS.set, await pictures.set(set)));
  for (const { set, boxes } of sets) {
    const info = stock.contents.find(set);
    if (info?.set !== set) throw new Error(`The catalog has no set ${set}`);
    onPage.push({ ...info, boxes, pieces: stock.box(set).pieces.count, versions: stock.box(set).pieces.unsure > 0, later: later.some((l) => l.set === set) });
  }

  const ways = new Ways();
  const authors = new Set<string>();
  const siteBuilds: SiteBuild[] = [];
  try {
    for (const b of builds) {
      say(b.build.title);
      const data = appData(b.build, library, (part) => pictures.shapeOf(part));
      for (const author of data.authors) authors.add(author);
      const own = join('builds', b.name);
      write(join(own, DATA_PATH), gzipSync(packSmall(data), { level: 9 }));
      write(join(own, WAYS_PATH), await ways.of(b.build));
      write(join(own, 'credits.txt'), credits(data.authors));
      write(join(own, 'steps.html'), viewerPage(b, { root, viewer, viewerStyle, visits }));
      await inParallel(picturesOf(b.about), 3, async ({ file }) => writePicture(`${b.name}-${file.replace('.jpg', '')}`, WIDTHS.photo, await pictures.photo(join(shelf, b.name, file))));
      const growth = growthOf(b);
      (await pictures.growth(b, growth.map((g) => g.pieces))).forEach((sizes, i) => writePicture(`${b.name}-growth-${i + 1}`, WIDTHS.small, sizes));
      const counts = taken(pile, asHeld(b.pieces, lines, library), library);
      if (withPile) for (const { shape, outlines } of onTable) write(`pictures/takes-${b.name}-${shape}.svg`, coverOf(outlines, (kind) => counts[kind]!));
      siteBuilds.push(describe(b, growth, library, stock, first, sets));
    }
  } finally {
    ways.stop();
  }

  say('The five rules');
  const faults: Fault[] = [];
  for (const rule of FAULTS) {
    const fault = readParts(join(import.meta.dirname, 'faults', `${rule}.json`), library);
    const { rules } = await checkBuild(fault.build, library, { rules: [rule], inventory: lines });
    const [finding] = rules[0]!.findings;
    if (rules[0]!.verdict !== 'fail') throw new Error(`site/faults/${rule}.json has to break the ${rule} rule, and does not`);
    // What follows is how to mend it.
    faults.push({ rule, says: finding!.message.split(/(?<=\.) (?=[A-Z])/)[0]! });
    writePicture(`fault-${rule}`, WIDTHS.small, (await pictures.small(fault.pieces, [{ view: VIEWS.hero, fill: 0.8 }]))[0]!);
  }

  const site: Site = {
    root,
    address,
    repo,
    style,
    visits,
    ...(choose !== undefined && { script: choose }),
    sets: onPage,
    pieces: pieces.count,
    pile: withPile,
    colors: new Set(lines.filter((l) => l.count + l.similar > 0).map((l) => l.color)).size,
    builds: siteBuilds,
    ...(lead !== undefined && { lead }),
    faults,
    authors: [...authors].sort((a, b) => a.localeCompare(b)),
  };
  write('index.html', indexPage(site).text);
  write('sets/index.html', setsPage(site).text);
  write('how/index.html', howPage(site).text);
  write('made/index.html', madePage(site).text);
  write('credits/index.html', creditsPage(site).text);
  if (withPages) {
    say('The pages of the sets');
    const parts = new Map(builds.map((b) => [b.name, asHeld(b.pieces, lines, library)]));
    const all = setPages(onPage, siteBuilds.map((b) => ({ ...b, parts: parts.get(b.name)! })), stock, library, (part) => pictures.shapeOf(part));
    for (const s of all) write(`sets/${numberOf(s.set.set)}/index.html`, setPage(site, s).text);
    const kinds = [...new Map(all.flatMap((s) => s.kinds.map((k) => [k.id, k]))).values()];
    (await pictures.pieces(kinds)).forEach((picture, i) => write(`pictures/pieces/${kinds[i]!.id}.webp`, picture));
    write('sets/choice.json', JSON.stringify(choiceOf(sets, builds, pile, stock, library)));
    for (const { shape, outlines } of onTable) write(`sets/table-${shape}.json`, JSON.stringify(outlines));
  }
  write('404.html', missingPage(site).text);
  for (const b of siteBuilds) write(`builds/${b.name}/index.html`, buildPage(site, b).text);
  write('credits.txt', credits(site.authors));
  write('licenses.txt', licenses());
  // Cloudflare reads this one only at the top.
  const headers = headersFor(root);
  writeFileSync(join(out, '_headers'), headers);
  files.set('_headers', headers.length);
  return { files, inScripts };
}

/** What the browser needs to know to switch sets off. */
export function choiceOf(sets: readonly MySet[], builds: readonly ShownBuild[], pile: readonly Laid[], stock: Stock, library: Library): Choice {
  const numbers = new Map<string, number>();
  const numbered = (counts: ReadonlyMap<string, number>, times = 1): number[] => [...counts].flatMap(([key, n]) => [numbers.get(key) ?? numbers.set(key, numbers.size).size - 1, n * times]);
  const onTable = new Map(pile.map(({ part, color }, i) => [`${part} ${color}`, i]));
  const { lines } = stock.all(sets);
  const held = builds.map((b) => asHeld(b.pieces, lines, library));
  const needs = held.map((pieces) => numbered(needsOf(pieces, library)));
  const needed = new Set(numbers.keys());
  return {
    sets: sets.map(({ set, boxes }) => {
      const box = stock.box(set);
      return {
        set,
        pieces: box.pieces.count * boxes,
        // What no build needs is of no use to know.
        gives: numbered(new Map([...givesOf(box.lines, library)].filter(([key]) => needed.has(key))), boxes),
        table: drawable(box).flatMap(({ part, color, count }) => {
          const kind = onTable.get(`${part} ${color}`);
          return kind === undefined ? [] : [kind, count * boxes];
        }),
      };
    }),
    builds: builds.map((b, i) => ({ name: b.name, title: b.build.title, needs: needs[i]!, takes: taken(pile, held[i]!, library).flatMap((n, kind) => (n > 0 ? [kind, n] : [])) })),
  };
}

/** The builds of the page: all in the folder, but for those whose about.json says `"website": false`. The largest one, which opens the page, is the first. */
export function buildsFor(shelf: string, library: Library): ShownBuild[] {
  const { shown, kept } = readShelf(shelf, library);
  if (kept.length > 0) throw new Error(`Not every build may be shown: ${kept.map(({ name, why }) => `${name}: ${why}`).join('; ')}`);
  const builds = shown.filter(({ about }) => about.website !== false);
  if (builds.length === 0) throw new Error(`There are no builds for the page in ${shelf}`);
  return builds.sort((a, b) => b.pieces.length - a.pieces.length || (a.name < b.name ? -1 : 1));
}

async function inParallel<T>(all: readonly T[], most: number, work: (item: T) => Promise<void>): Promise<void> {
  const waiting = [...all];
  const worker = async (): Promise<void> => {
    for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) await work(item);
  };
  await Promise.all(Array.from({ length: most }, worker));
}

/** The folder of the address, with "/" at both ends. */
export function rootOf(address: string): string {
  const { pathname, search, hash, protocol } = new URL(address);
  if (!pathname.endsWith('/') || search !== '' || hash !== '' || protocol !== 'https:') throw new Error(`The address has to be like "https://example.com/bricks/": ${address}`);
  return pathname;
}

type Write = (path: string, content: string | Uint8Array) => void;

/** Scripts and styles in one file each, with the fonts beside them. Their names change with what is in them. */
async function assets({ root, address, repo }: Pick<Site, 'root' | 'address' | 'repo'>, write: Write, switches: boolean): Promise<{ viewer: string; viewerStyle: string; style: string; choose?: string; visits: string; inScripts: Exported['inScripts'] }> {
  const entries = { viewer: join(ROOT, 'src/app/main.ts'), 'viewer-style': join(ROOT, 'src/app/style.css'), site: join(import.meta.dirname, 'site.css'), visits: join(import.meta.dirname, 'visits.ts'), ...(switches && { choose: join(import.meta.dirname, 'choose.ts') }) };
  const { outputFiles, metafile } = await bundle({
    entryPoints: entries,
    absWorkingDir: ROOT,
    outdir: join(ROOT, 'assets'),
    entryNames: '[name]-[hash]',
    assetNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    // Keeps PostHog in a file of its own, which visits.ts fetches when the page is shown.
    splitting: true,
    define: { SITE_HOST: JSON.stringify(new URL(address).hostname), SITE_CODE: JSON.stringify(repo) },
    publicPath: `${root}assets/`,
    loader: { '.woff2': 'file' },
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022', 'chrome123', 'safari17.5', 'firefox128'],
    legalComments: 'none',
    metafile: true,
    write: false,
  });
  for (const { path, contents } of outputFiles) write(`assets/${path.slice(join(ROOT, 'assets').length + 1)}`, contents);
  const named = (entry: string): string => {
    const found = Object.entries((metafile as Metafile).outputs).find(([, o]) => o.entryPoint !== undefined && resolve(ROOT, o.entryPoint) === entry);
    return found![0];
  };
  const viewer = named(entries.viewer);
  const choose = entries.choose === undefined ? undefined : named(entries.choose);
  const visits = named(entries.visits);
  const inputs = (script: string): string[] => Object.keys(metafile.outputs[script]!.inputs);
  return { viewer, viewerStyle: named(entries['viewer-style']), style: named(entries.site), ...(choose !== undefined && { choose }), visits, inScripts: { viewer: inputs(viewer), choose: choose === undefined ? [] : inputs(choose), visits: inputs(visits) } };
}

/** The app's own page, with the names of the files on the site. */
function viewerPage({ build }: ShownBuild, { root, viewer, viewerStyle, visits }: { root: string; viewer: string; viewerStyle: string; visits: string }): string {
  let page = readFileSync(join(ROOT, 'src/app/index.html'), 'utf8');
  const replace = (what: string, by: string): void => {
    if (page.split(what).length !== 2) throw new Error(`src/app/index.html should have ${what} once`);
    page = page.replace(what, () => by);
  };
  replace('<title>Brick build</title>', html`<title>${build.title}: instructions</title>\n    <link rel="preload" href="${DATA_PATH}" as="fetch" crossorigin />`.text);
  replace('href="/style.css"', `href="${root}${viewerStyle}"`);
  replace('src="/main.ts"></script>', `src="${root}${viewer}"></script>\n    <script type="module" src="${root}${visits}"></script>`);
  replace('<body ', '<body data-where="site" ');
  replace('<p id="message" role="status">', '<noscript><p class="no-script">The steps are drawn in 3D by your browser, and for that it needs JavaScript. <a href="./">Back to the pictures of this build</a></p></noscript>\n    <p id="message" role="status">');
  return page;
}

/** Steps of the build itself, evenly spread over its pieces, the finished one last. */
export function growthOf({ build, pieces }: Pick<ShownBuild, 'build' | 'pieces'>): { page: number; pieces: number }[] {
  const steps = bookletPages(build).flatMap((p, i) => (p.assembly ? [] : [{ page: i + 1, pieces: pieces.findLastIndex((x) => x.steps[0] === p.step) + 1 }]));
  const wanted = Array.from({ length: GROWTH }, (_, i) => ((i + 1) * pieces.length) / GROWTH);
  const chosen = wanted.map((n) => steps.reduce((best, s) => (Math.abs(s.pieces - n) < Math.abs(best.pieces - n) ? s : best)));
  // Close to the end two steps can look the same.
  return chosen.filter((s, i) => i === chosen.length - 1 || chosen[i + 1]!.pieces - s.pieces > 0.04 * pieces.length);
}

function describe({ name, build, pieces, about, report }: ShownBuild, growth: SiteBuild['growth'], library: Library, stock: Stock, first: readonly MySet[], sets: readonly MySet[]): SiteBuild {
  const counts = new Map<number, number>();
  for (const { color } of pieces) counts.set(color, (counts.get(color) ?? 0) + 1);
  const colors = [...counts].map(([code, count]) => ({ value: library.colors.get(code)!.value, name: colorName(library.colors.get(code)!.name), count }));
  const fromFirst = stock.boxesFor(pieces, first);
  const boxes = (fromFirst.length > 0 ? fromFirst : stock.boxesFor(pieces, sets)).map((b) => ({ boxes: b.boxes, set: b.set.replace(/-1$/, ''), name: stock.contents.find(b.set)!.name }));
  if (boxes.length === 0) throw new Error(`"${build.title}" needs pieces that are not in the sets`);
  return { name, title: build.title, about, pieces: pieces.length, colors: colors.sort((a, b) => rankOf(a.value) - rankOf(b.value)), steps: bookletPages(build).length, first: fromFirst.length > 0, boxes, checked: report.checked, growth };
}

function readParts(file: string, library: Library): { build: ShownBuild['build']; pieces: PlacedPart[] } {
  const read = readBuild(file, library);
  if (!read.ok) throw new Error(describeProblems(file, read));
  return { build: read.build, pieces: flattenBuild(read.build) };
}

function licenses(): string {
  const packages = { 'three.js': 'three', 'Young Serif': '@fontsource/young-serif', Figtree: '@fontsource-variable/figtree', 'posthog-js': 'posthog-js' };
  return Object.entries(packages)
    .map(([name, folder]) => `${name}\n${'='.repeat(name.length)}\n\n${readFileSync(join(ROOT, 'node_modules', folder, 'LICENSE'), 'utf8').trim()}\n`)
    .join('\n\n');
}

/** What browsers are told with the files, in Cloudflare's format. The first rule makes sure that nothing comes from elsewhere, and that nothing is sent but to PostHog. */
export function headersFor(root: string): string {
  return `${root}*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ${HOST}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
${root}assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
}
