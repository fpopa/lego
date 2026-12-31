/** A build on its way into the home: checked, photographed, shown and built, in Chrome. */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { bookletPages } from '../../src/app/booklet.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { flattenBuild, parseBuild } from '../../src/format/build.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { without } from '../../src/home/about.ts';
import { addBuild } from '../../src/home/add-build.ts';
import { Dismissed } from '../../src/home/dismissed.ts';
import { MySets } from '../../src/home/my-sets.ts';
import { Places } from '../../src/home/places.ts';
import { readShelf, SHELF, type StoredReport } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';
import { startApp } from '../../src/server/app.ts';
import { startHome } from '../../src/server/home.ts';
import { closePages, openPage } from './pages.ts';

const library = openLibrary();
const catalog = openCatalog();
const file = join(import.meta.dirname, '../../examples/gate.json');
const parsed = parseBuild(JSON.parse(readFileSync(file, 'utf8')));
if (!parsed.ok) throw new Error('examples/gate.json is not valid');
const { build } = parsed;
const pieces = flattenBuild(build);
const enough = pieces.map(({ part, color }) => ({ part, color, count: pieces.length }));

const folder = mkdtempSync(join(tmpdir(), 'lego-builds-'));
const shelf = join(folder, 'builds');
const adding = { file, shelf, library, size: { width: 320, height: 240 }, samples: 4 };
const mySets = new MySets(join(folder, 'sets.json'));
let browser: Browser;
let server: ViteDevServer;
let address: string;
beforeAll(async () => {
  server = await startHome({ library, catalog, mySets, places: new Places(join(folder, 'places.json')), dismissed: new Dismissed(join(folder, 'dismissed.json')), shelf, port: 5600, cache: 'test-builds' });
  address = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
  browser = await launchChrome();
});
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser.close();
  await server.close();
  rmSync(folder, { recursive: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
  const page = await openPage(browser);
  const errors: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(address + path, { waitUntil: 'domcontentloaded' });
  return { page, errors };
}
const bodyOf = (page: Page): Promise<string> => page.$eval('body', (e) => e.innerText.replace(/\s+/g, ' '));

it('writes nothing for a build that does not pass, or has another name than an address can have', async () => {
  const { report, written } = await addBuild({ ...adding, name: 'gate', inventory: [] });
  expect([report.verdict, written, existsSync(shelf)]).toEqual(['fail', [], false]);
  await expect(addBuild({ ...adding, name: '../gate', inventory: enough })).rejects.toThrow(/not a name/);
  // To look at while designing. The home still does not show it.
  await addBuild({ ...adding, name: 'gate', inventory: [], anyway: true });
  expect(existsSync(join(shelf, 'gate', 'cover.jpg'))).toBe(true);
  const { page } = await open('/builds/gate');
  expect(await bodyOf(page)).toContain('There is no build "gate" that is ready to be shown.');
  rmSync(shelf, { recursive: true });
});

it('leaves sub-assemblies out of a picture', () => {
  const [assembly] = Object.keys(build.assemblies!);
  const rest = flattenBuild(without(build, [assembly!]));
  expect(rest.length).toBeLessThan(pieces.length);
  expect(rest.every((p) => !p.path.includes('/'))).toBe(true);
});

it('shows a build once it is added, and keeps the words written for it', async () => {
  expect((await addBuild({ ...adding, name: 'gate', inventory: enough })).written).toHaveLength(4);
  const about = join(shelf, 'gate', 'about.json');
  const words = JSON.parse(readFileSync(about, 'utf8')) as object;
  writeFileSync(about, JSON.stringify({ ...words, story: 'Open to all.', page: '#f3b27a', pictures: [{ side: { angle: 180, height: 10 }, caption: 'From behind' }] }));
  await addBuild({ ...adding, name: 'gate', inventory: enough, boxesFor: () => [{ set: '60411-1', boxes: 1 }] });
  expect((JSON.parse(readFileSync(join(shelf, 'gate', 'report.json'), 'utf8')) as StoredReport).sets).toEqual([{ set: '60411-1', boxes: 1 }]);
  expect(readdirSync(join(shelf, 'gate')).sort()).toEqual(['about.json', 'build.json', 'cover.jpg', 'picture-1.jpg', 'report.json']);

  // No sets yet: the build is there, but not to be built.
  const { page, errors } = await open('/');
  expect(await bodyOf(page)).toMatch(/What could your bricks become\?.*8 pieces short of 8\. .*Look around/);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('.rows .short')]);
  expect(await bodyOf(page)).toContain('Eight pieces short');
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')));
  await page.waitForFunction(() => [...document.images].every((i) => i.naturalWidth > 0), { timeout: 60_000 });
  expect(errors).toEqual([]);
});

it('dismisses a build from the first page, undoes it, and brings it back from the list', async () => {
  const kept = (): string[] => new Dismissed(join(folder, 'dismissed.json')).all();
  const { page, errors } = await open('/');
  await page.click('#dismiss-gate');
  await page.waitForSelector('#undo');
  expect([await page.$('.rows li'), kept(), await page.evaluate(() => document.activeElement!.id)]).toEqual([null, ['gate'], 'undo']);
  await page.click('#undo');
  await page.waitForSelector('.rows li');
  // Without a reload: the keyboard is at the build that came back.
  expect([await page.$('#undo'), kept(), await page.evaluate(() => document.activeElement!.id)]).toEqual([null, [], 'dismiss-gate']);

  // From its own page, and then with another browser, which shows the same.
  await page.goto(`${address}/builds/gate`);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#dismiss-gate')]);
  expect(await page.$('#undo')).not.toBeNull();
  const { page: other } = await open('/');
  await Promise.all([other.waitForNavigation({ waitUntil: 'domcontentloaded' }), other.click('a[href="/dismissed"]')]);
  expect(await other.$eval('.dismissed h2', (e) => e.textContent)).toBe(build.title);
  await Promise.all([other.waitForNavigation({ waitUntil: 'domcontentloaded' }), other.click('.dismissed button')]);
  expect([(await other.$$('.rows li')).length, kept()]).toEqual([1, []]);
  expect(errors).toEqual([]);
});

it('takes a dismissal from a page opened at another address of this Mac, and from no other site', async () => {
  const send = (host: string, origin: string, body: string): Promise<number> =>
    new Promise((done, fail) => {
      const sent = request({ host: '127.0.0.1', port: new URL(address).port, path: '/dismissed', method: 'POST', headers: { Host: host, Origin: origin } }, (r) => (r.resume(), done(r.statusCode!)));
      sent.on('error', fail).end(body);
    });
  // An address from the range that Tailscale gives out.
  const there = '100.64.0.1:5173';
  expect(await send(there, `http://${there}`, 'build=gate&dismissed=yes')).toBe(303);
  expect(await send(there, `http://${there}`, 'build=gate&dismissed=no')).toBe(303);
  expect(await send(there, 'http://elsewhere.example', 'build=gate&dismissed=yes')).toBe(403);
  expect(await send(there, `http://${there}`, 'build=gone&dismissed=yes')).toBe(404);
  expect(await send(there, `http://${there}`, 'build=gate')).toBe(400);
  expect(new Dismissed(join(folder, 'dismissed.json')).all()).toEqual([]);
});

it('goes from the page to the steps, and back to where one stopped', async () => {
  const { page, errors } = await open('/builds/gate/steps#1');
  const ready = (): Promise<unknown> => page.waitForFunction(() => 'stage' in globalThis);
  await ready();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('#number')!.textContent === '2');
  await page.waitForNetworkIdle();
  // From the 3D view the steps go on in the same place.
  await page.goto('about:blank');
  await page.goto(`${address}/builds/gate/steps#3d`);
  await ready();
  await page.click('#mode-steps');
  expect(await page.$eval('#number', (e) => e.textContent)).toBe('2');
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#leave')]);
  expect(new URL(page.url()).pathname).toBe('/builds/gate/');
  expect(new Places(join(folder, 'places.json')).of('gate', bookletPages(build).length)).toBe(2);
  expect(errors).toEqual([]);
});

it('keeps the packages of the home apart from those of a single build, so that neither empties the folder of the other', async () => {
  const servers = [await startHome({ library, catalog, mySets, places: new Places(join(folder, 'places.json')), dismissed: new Dismissed(join(folder, 'dismissed.json')), shelf, port: 5650 }), await startApp({ file, library, port: 5650 })];
  expect(new Set(servers.map((s) => s.config.cacheDir)).size).toBe(2);
  for (const s of servers) await s.close();
});

it('knows for each build here which boxes have all of its pieces', () => {
  const stock = new Stock(library, catalog);
  const { shown, kept } = readShelf(SHELF, library);
  expect(kept).toEqual([]);
  for (const { name, pieces: needed, report } of shown) {
    expect(report.sets, name).toBeDefined();
    expect(stock.shortages(needed, report.sets!), name).toEqual([]);
    const [first, ...others] = report.sets!;
    expect(stock.supply(needed, [{ ...first!, use: false }, ...others], report.sets), name).toMatchObject({ off: [first], more: [], nowhere: 0 });
    expect(stock.supply(needed, others, report.sets), name).toMatchObject({ off: [], more: [first], nowhere: 0 });
  }
});

it('says which boxes to open, and not one too many', () => {
  const stock = new Stock(library, catalog);
  const [first, second] = [stock.box('60411-1').lines, stock.box('10281-1').lines].map((lines) => lines.filter((l) => l.count > 0));
  const needs = (lines: typeof first, times: number) => lines!.flatMap(({ part, color, count }) => Array.from({ length: count * times }, (_, i) => ({ path: `${part}-${color}-${i}`, part, color })));
  const mine = [{ set: '10281-1', boxes: 1 }, { set: '60411-1', boxes: 3 }];
  expect(stock.boxesFor(needs(first, 2), mine)).toEqual([{ set: '60411-1', boxes: 2 }]);
  expect(stock.boxesFor(needs(second, 1), mine)).toEqual([{ set: '10281-1', boxes: 1 }]);
  expect(stock.boxesFor(needs(second, 2), mine)).toEqual([]);

  // A part of a figure that only looks alike counts when the build names it.
  const line = stock.box('60509-1').lines.find((l) => l.part === '76382' && l.count === 0)!;
  const real = line.from[0]!;
  const worn = (n: number, named = true) =>
    Array.from({ length: n }, (_, i) => ({ path: `p${i}`, part: line.part, color: line.color, ...(named && { yours: { part: real.part } }) }));
  const crew = [...mine, { set: '60509-1', boxes: 3 }];
  expect(stock.boxesFor(worn(real.count + 1), crew)).toEqual([{ set: '60509-1', boxes: 2 }]);
  expect(stock.boxesFor(worn(3 * real.count + 1), crew)).toEqual([]);
  expect(stock.boxesFor(worn(1, false), crew)).toEqual([]);
  // Counted again when a box goes.
  expect(stock.shortages(needs(first, 2), mine)).toEqual([]);
  expect(stock.shortages(needs(first, 2), [{ set: '60411-1', boxes: 1 }]).length).toBe(first!.length);
});
