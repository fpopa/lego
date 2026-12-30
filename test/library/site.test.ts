/** The showcase page as it goes online: every file of it, and opened in Chrome. The pictures are blank here: drawing them takes minutes without a graphics chip. */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { homedir, hostname, tmpdir, userInfo } from 'node:os';
import { join, posix } from 'node:path';
import type { Browser, HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { SETS } from '../../designs/sets.ts';
import { buildsFor, exportSite, type Exported } from '../../site/export.ts';
import { SitePictures, WIDTHS } from '../../site/pictures.ts';
import { serveSite } from '../../site/serve.ts';
import { ADDRESS, REPO } from '../../site/settings.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome, openPage } from '../../src/headless/chrome.ts';
import { readShelf, SHELF } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';

/** One white pixel. */
const PIXEL = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const blank = (widths: readonly number[]): Buffer[] => widths.map(() => PIXEL);

class BlankPictures extends SitePictures {
  override opening = async (_: unknown, tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.openingTall : WIDTHS.opening);
  override share = async (): Promise<Buffer> => PIXEL;
  override pileOf = async (tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.pileTall : WIDTHS.pile);
  override set = async (): Promise<Buffer[]> => blank(WIDTHS.set);
  override photo = async (): Promise<Buffer[]> => blank(WIDTHS.photo);
  override growth = async (_: unknown, counts: readonly number[]): Promise<Buffer[][]> => counts.map(() => blank(WIDTHS.small));
  override small = async (_: unknown, shots: readonly unknown[]): Promise<Buffer[][]> => shots.map(() => blank(WIDTHS.small));
}

const out = mkdtempSync(join(tmpdir(), 'lego-site-'));
/** Those that are on the page. */
const builds = readdirSync(SHELF).filter((name) => JSON.parse(readFileSync(join(SHELF, name, 'about.json'), 'utf8')).website !== false).sort();
const OFF = '10281-1';
let exported: Exported;
let browser: Browser;
let server: Server;
let address: string;

beforeAll(async () => {
  const [library, catalog] = [openLibrary(), openCatalog()];
  const sets = SETS.map(({ set, count }) => ({ set, boxes: count }));
  // One that is switched off, which the page must not have.
  exported = await exportSite({ out, library, catalog, sets: [...sets, { set: OFF, boxes: 1, use: false }], address: ADDRESS, repo: REPO, pictures: new BlankPictures(library, new Stock(library, catalog), sets) });
  ({ server, address } = await serveSite(out));
  browser = await launchChrome();
}, 300_000);
afterAll(async () => {
  await browser?.close();
  server?.close();
  rmSync(out, { recursive: true });
});

const read = (path: string): string => readFileSync(join(out, path), 'utf8');
const ending = (end: string): string[] => [...exported.files.keys()].filter((f) => f.endsWith(end));

it('shows the sets in use, and none that is switched off', () => {
  const page = read('index.html');
  for (const { set } of SETS) expect(page, set).toContain(`pictures/set-${set}-`);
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

it('links only to files that are there', () => {
  const there = (link: string, from: string): void => {
    const path = posix.join('/', posix.dirname(from), '').concat('/');
    const { pathname } = new URL(link, `http://site${path.replace('//', '/')}`);
    const file = decodeURIComponent(pathname).slice(1);
    expect([file, `${file}.html`, `${file}index.html`].some((f) => exported.files.has(f)), `${link} in ${from}`).toBe(true);
  };
  for (const page of ending('.html')) {
    const text = read(page);
    const links = [...text.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]!).concat([...text.matchAll(/srcset="([^"]*)"/g)].flatMap((m) => m[1]!.split(', ').map((s) => s.split(' ')[0]!)));
    for (const link of [...links, ...[...text.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!)]) {
      if (!/^(?:https:|data:|#)/.test(link)) there(link, page);
    }
  }
  for (const style of ending('.css')) for (const [, link] of read(style).matchAll(/url\("?([^)"]*)"?\)/g)) if (!link!.startsWith('data:')) there(link!, style);
});

it('loads nothing from another host, in no page and no style', () => {
  for (const page of ending('.html')) {
    expect(read(page)).not.toMatch(/(?:src|srcset|action|poster)="(?:https?:)?\/\//);
    for (const [tag] of read(page).matchAll(/<link [^>]*href="https?:[^>]*>/g)) expect(tag).toContain('rel="canonical"');
  }
  for (const style of ending('.css')) expect(read(style)).not.toMatch(/url\("?(?:https?:)?\/\/|@import/);
});

it('ships neither the checker, nor what it knows of connections, nor the validator', () => {
  const ours = exported.inScripts.filter((f) => !f.includes('node_modules'));
  expect(ours).toContain('src/app/main.ts');
  expect(ours.filter((f) => /checker|connections|format\/build/.test(f))).toEqual([]);
  expect(new Set(exported.inScripts.filter((f) => f.includes('node_modules')).map((f) => f.split('node_modules/')[1]!.split('/')[0]))).toEqual(new Set(['three']));
});

it('tells nothing about the computer it was made on, or whose it is', () => {
  const private_ = [homedir(), hostname(), ...(userInfo().username.length > 4 ? [`/${userInfo().username}/`] : [])];
  for (const file of exported.files.keys()) {
    if (/\.(?:webp|jpg|woff2|bin)$/.test(file)) continue;
    for (const word of private_) expect(read(file).includes(word), `${word} in ${file}`).toBe(false);
    expect(read(file).match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/g) ?? [], file).toEqual([]);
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

it('shows the first page without script, and lights up what a build takes', async () => {
  const { page, asked, errors } = await open('/', false);
  expect(await page.$$eval('.spread h2', (all) => all.length)).toBe(builds.length);
  expect(await page.$eval('.taken', (e) => getComputedStyle(e).maskImage)).toBe('none');
  await page.click(`.pile label:has([value=${builds[0]}])`);
  expect(await page.$eval('.taken', (e) => getComputedStyle(e).maskImage)).toContain(`takes-${builds[0]}`);
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => /build\.bin|viewer-.*\.js/.test(url))).toEqual([]);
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
