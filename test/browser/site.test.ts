/** The showcase page as it goes online: every file of it, and opened in Chrome. The pictures are blank here: drawing them takes minutes without a graphics chip. */
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { homedir, hostname, tmpdir, userInfo } from 'node:os';
import { join, posix } from 'node:path';
import type { Browser, HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { buildsFor, exportSite, type Exported } from '../../site/export.ts';
import { SitePictures, WIDTHS } from '../../site/pictures.ts';
import { serveSite } from '../../site/serve.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { ADDRESS, LEAD, REPO } from '../../site/settings.ts';
import { without, type Choice } from '../../site/choice.ts';
import { findShortages } from '../../src/checker/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { readShelf, SHELF } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';
import { closePages, openPage } from './pages.ts';

/** One white pixel. */
const PIXEL = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const blank = (widths: readonly number[]): Buffer[] => widths.map(() => PIXEL);

class BlankPictures extends SitePictures {
  override opening = async (_: unknown, tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.openingTall : WIDTHS.opening);
  override share = async (): Promise<Buffer> => PIXEL;
  override pileOf = async (tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.pileTall : WIDTHS.pile);
  override set = async (): Promise<Buffer[]> => blank(WIDTHS.set);
  override pieces = async (kinds: readonly unknown[]): Promise<Buffer[]> => kinds.map(() => PIXEL);
  override photo = async (): Promise<Buffer[]> => blank(WIDTHS.photo);
  override growth = async (_: unknown, counts: readonly number[]): Promise<Buffer[][]> => counts.map(() => blank(WIDTHS.small));
  override small = async (_: unknown, shots: readonly unknown[]): Promise<Buffer[][]> => shots.map(() => blank(WIDTHS.small));
}

const out = mkdtempSync(join(tmpdir(), 'lego-site-'));
/** Those that are on the page. */
const builds = readdirSync(SHELF).filter((name) => JSON.parse(readFileSync(join(SHELF, name, 'about.json'), 'utf8')).website !== false).sort();
const OFF = '10281-1';
/** Kept off the page by its about.json: whether its sky has room to turn is calculated only. */
const KEPT_OFF = 'the-day-shift';
let exported: Exported;
let browser: Browser;
let server: Server;
let address: string;

beforeAll(async () => {
  const [library, catalog] = [openLibrary(), openCatalog()];
  const sets = [...FIRST, ...LATER];
  // One that is switched off, which the page must not have.
  exported = await exportSite({ out, library, catalog, sets: FIRST, later: [...LATER, { set: OFF, boxes: 1, use: false }], lead: LEAD, address: ADDRESS, repo: REPO, pictures: new BlankPictures(library, new Stock(library, catalog), sets) });
  ({ server, address } = await serveSite(out));
  browser = await launchChrome();
}, 300_000);
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser?.close();
  server?.close();
  rmSync(out, { recursive: true });
});

const read = (path: string): string => readFileSync(join(out, path), 'utf8');
const ending = (end: string): string[] => [...exported.files.keys()].filter((f) => f.endsWith(end));

it('shows the sets in use, and none that is switched off', () => {
  const page = read('sets/index.html');
  for (const { set } of [...FIRST, ...LATER]) expect(page, set).toContain(`<p>${set.replace(/-1$/, '')}, 20`);
  expect(page).not.toContain('pictures/set-');
  expect(page).not.toContain(OFF);
  expect([...exported.files.keys()].filter((f) => f.includes(OFF))).toEqual([]);
});

it('has every file of every build', () => {
  expect(builds.length).toBeGreaterThan(0);
  for (const name of builds) {
    for (const file of ['index.html', 'steps.html', 'build.bin', 'ways.json', 'credits.txt']) expect(exported.files.get(`builds/${name}/${file}`), `${name}/${file}`).toBeGreaterThan(0);
    expect(read(`builds/${name}/credits.txt`)).toContain('https://creativecommons.org/licenses/by/4.0/');
    // What a phone has to load before it shows a step. 25 MiB is the most that Cloudflare takes.
    expect(exported.files.get(`builds/${name}/build.bin`)).toBeLessThan(700_000);
  }
});

it('has nine builds, the whale first, and nothing of the one that is kept off', () => {
  expect(builds.length).toBe(9);
  const cards = [...read('index.html').matchAll(/<li id="([\w-]+)" style/g)].map((m) => m[1]!);
  expect(cards[0]).toBe('whale');
  expect([...cards].sort()).toEqual(builds);
  expect([...exported.files.keys()].filter((f) => f.includes(KEPT_OFF))).toEqual([]);
  for (const page of [...ending('.html'), ...ending('.json')]) expect(read(page), page).not.toMatch(/the-day-shift|The Day Shift/);
  expect(existsSync(join(SHELF, KEPT_OFF, 'build.json'))).toBe(true);
});

it('gives no score of a build, on no page', () => {
  const scores = readdirSync(SHELF).flatMap((name) => (JSON.parse(readFileSync(join(SHELF, name, 'about.json'), 'utf8')) as { judged?: number }).judged ?? []);
  expect(scores.length).toBeGreaterThan(5);
  for (const page of ending('.html')) {
    const text = read(page).replace(/<(?:style|script)[^]*?<\/(?:style|script)>/g, '').replace(/<blockquote>.*?<\/blockquote>/g, '').replace(/<[^>]*>/g, ' ');
    for (const score of scores) expect(text, `${score} in ${page}`).not.toMatch(new RegExp(`(?<![\\d.])${String(score).replace('.', '\\.')}(?!\\d)`));
    expect(text, page).not.toMatch(/out of 5|of 5(?![,\d])|judges? gave|not judged|judged again|been judged|\bscores?\b|passing is not enough/i);
  }
});

it('keeps a build off the page that says so, and leaves it in the app', () => {
  const shelf = mkdtempSync(join(tmpdir(), 'lego-shelf-'));
  try {
    cpSync(SHELF, shelf, { recursive: true });
    const about = join(shelf, builds[0]!, 'about.json');
    writeFileSync(about, JSON.stringify({ ...JSON.parse(readFileSync(about, 'utf8')), website: false }));
    const library = openLibrary();
    expect(buildsFor(shelf, library).map((b) => b.name).sort()).toEqual(builds.slice(1));
    expect(readShelf(shelf, library).shown.map((b) => b.name)).toContain(builds[0]);
  } finally {
    rmSync(shelf, { recursive: true });
  }
});

/** Every link in the pages and styles of an export leads to one of its files. */
function checkLinks({ files }: Exported, read: (path: string) => string): void {
  const there = (link: string, from: string): void => {
    const path = posix.join('/', posix.dirname(from), '').concat('/');
    const { pathname } = new URL(link, `http://site${path.replace('//', '/')}`);
    const file = decodeURIComponent(pathname).slice(1);
    expect([file, `${file}.html`, `${file}index.html`].some((f) => files.has(f)), `${link} in ${from}`).toBe(true);
  };
  const ending = (end: string): string[] => [...files.keys()].filter((f) => f.endsWith(end));
  for (const page of ending('.html')) {
    const text = read(page);
    const links = [...text.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]!).concat([...text.matchAll(/srcset="([^"]*)"/g)].flatMap((m) => m[1]!.split(', ').map((s) => s.split(' ')[0]!)));
    for (const link of [...links, ...[...text.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!)]) {
      if (!/^(?:https:|data:|#)/.test(link)) there(link, page);
    }
  }
  for (const style of ending('.css')) for (const [, link] of read(style).matchAll(/url\("?([^)"]*)"?\)/g)) if (!link!.startsWith('data:')) there(link!, style);
}

it('links only to files that are there', () => checkLinks(exported, read));

it('without lists of pieces has every set and build, no page or script of the sets, and no link to one', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'lego-site-'));
  try {
    const [library, catalog] = [openLibrary(), openCatalog()];
    const sets = [...FIRST, ...LATER];
    const bare = await exportSite({ out: folder, library, catalog, sets: FIRST, later: LATER, setPages: false, lead: LEAD, address: ADDRESS, repo: REPO, pictures: new BlankPictures(library, new Stock(library, catalog), sets) });
    const readBare = (path: string): string => readFileSync(join(folder, path), 'utf8');
    checkLinks(bare, readBare);
    const names = [...bare.files.keys()];
    expect(names.filter((f) => /^sets\/|^pictures\/pieces\/|choose/.test(f))).toEqual(['sets/index.html']);
    expect(names.filter((f) => /^builds\//.test(f)).sort()).toEqual([...exported.files.keys()].filter((f) => /^builds\//.test(f)).sort());
    const index = readBare('sets/index.html');
    for (const { set } of sets) expect(index, set).toContain(`<p>${set.replace(/-1$/, '')}, 20`);
    expect(names.filter((f) => /^pictures\/set-/.test(f))).toEqual([]);
    expect(index).not.toMatch(/<script|class="switch"|Tap one/);
  } finally {
    rmSync(folder, { recursive: true });
  }
}, 300_000);

it('loads nothing from another host, in no page and no style', () => {
  for (const page of ending('.html')) {
    expect(read(page)).not.toMatch(/(?:src|srcset|action|poster)="(?:https?:)?\/\//);
    for (const [tag] of read(page).matchAll(/<link [^>]*href="https?:[^>]*>/g)) expect(tag).toContain('rel="canonical"');
  }
  for (const style of ending('.css')) expect(read(style)).not.toMatch(/url\("?(?:https?:)?\/\/|@import/);
});

it('ships neither the checker, nor what it knows of connections, nor the validator', () => {
  const ours = exported.inScripts.viewer.filter((f) => !f.includes('node_modules'));
  expect(ours).toContain('src/app/main.ts');
  expect(ours.filter((f) => /checker|connections|format\/build/.test(f))).toEqual([]);
  expect(new Set(exported.inScripts.viewer.filter((f) => f.includes('node_modules')).map((f) => f.split('node_modules/')[1]!.split('/')[0]))).toEqual(new Set(['three']));
  expect([...exported.inScripts.choose].sort()).toEqual(['site/choice.ts', 'site/choose.ts']);
});

it('tells nothing about the computer it was made on, or whose it is', () => {
  const private_ = [homedir(), hostname(), ...(userInfo().username.length > 4 ? [`/${userInfo().username}/`] : [])];
  for (const file of exported.files.keys()) {
    if (/\.(?:webp|jpg|woff2|bin)$/.test(file)) continue;
    for (const word of private_) expect(read(file).includes(word), `${word} in ${file}`).toBe(false);
    expect(read(file).match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/g) ?? [], file).toEqual([]);
  }
});

it('counts in the browser as the checker does, whatever is switched off', () => {
  const choice = JSON.parse(read('sets/choice.json')) as Choice;
  const [library, sets] = [openLibrary(), [...FIRST, ...LATER]];
  const stock = new Stock(library, openCatalog());
  const shown = buildsFor(SHELF, library);
  // Each set alone switched off, each alone in use, and a mix that is the same every time.
  const offs = [...sets.keys()].flatMap((i) => [(j: number) => j === i, (j: number) => j !== i, (j: number) => (j * 7 + i * 5) % 11 < 3]);
  for (const isOff of offs) {
    const on = sets.filter((_, i) => !isOff(i));
    const left = without(choice, new Set(sets.filter((_, i) => isOff(i)).map(({ set }) => set)));
    const inventory = stock.all(on);
    expect(left.pieces).toBe(inventory.pieces.count);
    for (const { name, pieces } of shown) {
      const missing = findShortages(pieces, inventory.lines, library).shortages.reduce((n, s) => n + s.users.length - s.there, 0);
      expect(left.missing.get(name), `${name} from ${on.map(({ set }) => set).join(' ')}`).toBe(missing);
    }
  }
});

it('has a page for every set, with each of its pieces', () => {
  const stock = new Stock(openLibrary(), openCatalog());
  for (const { set } of [...FIRST, ...LATER]) {
    const text = read(`sets/${set.replace('-1', '')}/index.html`);
    const counts = [...text.matchAll(/<b>([\d,]+)<span/g)].map((m) => Number(m[1]!.replace(',', '')));
    const undrawn = stock.box(set).unmapped.reduce((n, u) => n + u.count, 0);
    expect(counts.reduce((a, b) => a + b, 0) + undrawn, set).toBe(stock.box(set).pieces.count);
  }
});

async function open(path: string, script = true): Promise<{ page: Page; asked: string[]; errors: string[] }> {
  const page = await openPage(browser);
  await page.setJavaScriptEnabled(script);
  await page.setViewport({ width: 480, height: 400 });
  const [asked, errors]: [string[], string[]] = [[], []];
  page.on('request', (r: HTTPRequest) => void (/^(?:data|blob):/.test(r.url()) || asked.push(r.url())));
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(address + path, { waitUntil: 'load' });
  return { page, asked, errors };
}

it('shows the first page without script, and every build on it', async () => {
  const { page, asked, errors } = await open('/', false);
  expect(await page.$$eval('.cards h2', (all) => all.length)).toBe(builds.length);
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => /build\.bin|viewer-.*\.js|choose/.test(url))).toEqual([]);
  // Of the other pages.
  expect(asked.filter((url) => /pictures\/(?:set-|fault-|takes-)|-growth-/.test(url))).toEqual([]);
  expect(errors).toEqual([]);
});

it('lights up what a build takes, without script', async () => {
  const { page, asked, errors } = await open('/sets/', false);
  expect(await page.$eval('.taken', (e) => getComputedStyle(e).maskImage)).toBe('none');
  await page.click(`.pile label:has([value=${builds[0]}])`);
  expect(await page.$eval('.taken', (e) => getComputedStyle(e).maskImage)).toContain(`takes-${builds[0]}`);
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => /build\.bin|viewer-.*\.js/.test(url))).toEqual([]);
  expect(errors).toEqual([]);
});

it('switches sets off at once, on this device only, and remembers it', async () => {
  const { page, asked, errors } = await open('/sets/');
  const board = (): Promise<string> => page.$eval('.board', (e) => (e.classList.contains('unseen') ? '' : (e as HTMLElement).innerText));
  expect(await board()).toBe('');
  expect(asked.filter((url) => url.endsWith('.json'))).toEqual([]);
  // Every build needs some of these.
  await page.click('button[value="11036-1"]');
  await page.waitForFunction(() => document.querySelector('.pile .table')!.classList.contains('some-off'));
  expect(await board()).toContain('18 of 19 sets');
  expect(await page.$eval('#pieces h2', (e) => (e as HTMLElement).innerText)).toMatch(/^[\d,]+ pieces of 5,289$/);
  await page.waitForFunction(() => /^url/.test(document.querySelector<HTMLElement>('.pile .table')!.style.getPropertyValue('--tall')));
  expect(await page.$$eval('.pile .short:not([hidden])', (all) => all.length)).toBeGreaterThan(0);

  await page.goto(`${address}/sets/11036/`);
  expect(await page.$eval('.switch', (e) => e.getAttribute('aria-checked'))).toBe('false');
  await page.click('.switch');
  await page.goto(`${address}/sets/`);
  expect(await board()).toBe('');
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(errors).toEqual([]);
});

it('shows a set without script, and opens the piece that a link leads to', async () => {
  const plain = await open('/sets/11036/', false);
  expect(await plain.page.$eval('.switch', (e) => getComputedStyle(e).display)).toBe('none');
  await plain.page.click('.kinds-of summary');
  expect(await plain.page.$eval('.kinds-of details[open] p', (e) => (e as HTMLElement).innerText)).toContain('in this set');
  const id = await plain.page.$eval('.kinds-of details:nth-of-type(5)', (e) => e.id);
  const { page, errors } = await open(`/sets/11036/#${id}`);
  await page.waitForSelector('.kinds-of details[open]');
  expect(await page.$$eval('.kinds-of details[open]', (all) => all.map((e) => e.id))).toEqual([id]);
  expect(errors).toEqual([]);
});

it.each(builds)('opens %s: its page, its steps with arrows, and the 3D view', async (name) => {
  const { page, asked, errors } = await open(`/builds/${name}/`);
  await page.setJavaScriptEnabled(true);
  await page.click('.acts .go');
  await page.waitForFunction(() => document.body.dataset['mode'] === 'steps', { timeout: 60_000 });
  expect(new URL(page.url()).pathname).toBe(`/builds/${name}/steps`);
  await page.waitForFunction(() => document.body.dataset['ways'] === 'ready');
  const steps = Number(await page.$eval('#progress', (e) => (e as HTMLInputElement).max));
  await page.keyboard.press('End');
  expect(await page.$eval('#progress-text', (e) => e.textContent)).toBe(`${steps} of ${steps}`);
  await page.click('#mode-3d');
  expect(await page.evaluate(() => document.body.dataset['mode'])).toBe('3d');
  await page.click('#leave');
  await page.waitForSelector('.facts');
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => url.endsWith('/place'))).toEqual([]);
  expect(errors).toEqual([]);
});

it('says why there are no steps without script, and what is wrong at an address that is not there', async () => {
  const { page } = await open(`/builds/${builds[0]}/steps`, false);
  expect(await page.$eval('.no-script', (e) => (e as HTMLElement).innerText)).toContain('needs JavaScript');
  expect(await page.$eval('.no-script', (e) => getComputedStyle(e).visibility)).toBe('visible');
  const lost = await open('/no/such/page');
  expect(await lost.page.$eval('h1', (e) => e.textContent)).toBe('There is nothing here');
});
