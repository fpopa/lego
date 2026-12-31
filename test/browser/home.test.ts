/** The home as a user has it: served, and opened in Chrome, with a list of sets of its own. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { RULES } from '../../src/checker/report.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { pictureKey, type About } from '../../src/home/about.ts';
import { Dismissed } from '../../src/home/dismissed.ts';
import { MySets } from '../../src/home/my-sets.ts';
import { Places } from '../../src/home/places.ts';
import { hashOf } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';
import { startHome } from '../../src/server/home.ts';
import { closePages, openPage, picturesIn } from './pages.ts';

vi.mock(import('../../src/headless/chrome.ts'), async (original) => (await import('./samples.ts')).drawsLess(await original()));

const library = openLibrary();
const catalog = openCatalog();
const folder = mkdtempSync(join(tmpdir(), 'lego-home-'));
const file = join(folder, 'sets.json');
const mySets = new MySets(file);
let server: ViteDevServer;
let browser: Browser;
let address: string;
beforeAll(async () => {
  server = await startHome({ library, catalog, mySets, places: new Places(join(folder, 'places.json')), dismissed: new Dismissed(join(folder, 'dismissed.json')), shelf: join(folder, 'builds'), pictures: picturesIn(folder, library), port: 5500, cache: 'test-home' });
  address = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
  browser = await launchChrome();
});
beforeEach(() => rmSync(file, { force: true }));
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser.close();
  await server.close();
  rmSync(folder, { recursive: true });
});

async function open(path = '/', script = true): Promise<{ page: Page; errors: string[] }> {
  const page = await openPage(browser);
  await page.setJavaScriptEnabled(script);
  const errors: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(address + path, { waitUntil: 'domcontentloaded' });
  return { page, errors };
}

function send(headers: Record<string, string>, body: string): Promise<number> {
  return new Promise((done, fail) => {
    const { port } = new URL(address);
    const sent = request({ host: '127.0.0.1', port, path: '/sets', method: 'POST', headers }, (r) => (r.resume(), done(r.statusCode!)));
    sent.on('error', fail).end(body);
  });
}

it('finds a set, shows it, adds it, changes its boxes, removes it and brings it back', async () => {
  const { page, errors } = await open();
  expect(await page.$eval('h1', (e) => e.textContent)).toBe('What could your bricks become?');
  await page.type('#find', '60411');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.found');
  // Nothing is added yet.
  expect(existsSync(file)).toBe(false);
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('.found img')!.naturalWidth > 0, { timeout: 60_000 });
  await page.click('#add');
  await page.waitForSelector('#set-60411-1');
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1 }]);

  await page.click('#set-60411-1 summary');
  await page.click('#more-60411-1');
  await page.waitForFunction(() => document.querySelector('#set-60411-1 summary')?.textContent === '2 boxes');
  // The page is not loaded anew: the keyboard stays where it was, and what is open stays open.
  expect(await page.evaluate(() => [document.activeElement!.id, document.querySelector('details')!.open])).toEqual(['more-60411-1', true]);
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 2 }]);

  await page.click('#remove-60411-1');
  await page.waitForSelector('#undo');
  expect(mySets.all()).toEqual([]);
  await page.click('#undo');
  await page.waitForSelector('#set-60411-1');
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 2 }]);
  expect(errors).toEqual([]);
});

/** A build of the pieces of one set, as the shelf holds it. */
function shelve(name: string, title: string, set: string): void {
  const own = join(folder, 'builds', name);
  const line = new Stock(library, catalog).box(set).lines.find((l) => l.count > 0)!;
  const about: About = { story: 'Small.', page: '#7cc0c4', side: { angle: 0, height: 0 }, pictures: [] };
  const build = JSON.stringify({ format: 'brick-build', version: 1, title, description: '', steps: [{ add: [{ id: 'a', part: line.part, color: line.color, position: [0, 0, 0] }] }] });
  mkdirSync(own, { recursive: true });
  writeFileSync(join(own, 'build.json'), build);
  writeFileSync(join(own, 'about.json'), JSON.stringify(about));
  writeFileSync(join(own, 'cover.jpg'), '');
  const rules = RULES.map((rule) => ({ rule, verdict: 'pass', summary: '' }));
  writeFileSync(join(own, 'report.json'), JSON.stringify({ build: hashOf(Buffer.from(build)), pictures: pictureKey(about), checked: '2026-12-30', rules, sets: [{ set, boxes: 1 }] }));
}

it('switches the pieces of a set off and on, and says what that does to the builds', async () => {
  shelve('small', 'Small Thing', '60411-1');
  try {
    mySets.put('60411-1', 1);
    const { page, errors } = await open('/sets');
    const note = (): Promise<string> => page.$eval('.undo p', (e) => e.textContent!.trim());
    const checked = (value: string): Promise<unknown> => page.waitForSelector(`#use-60411-1[aria-checked="${value}"]`);
    await page.click('#use-60411-1');
    await checked('false');
    expect(await note()).toBe('You can no longer build Small Thing.');
    expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1, use: false }]);
    expect(await page.evaluate(() => document.activeElement!.id)).toBe('use-60411-1');

    // Another device: the pieces are gone, and the build says where they are.
    const { page: other } = await open('/');
    expect(await other.$eval('.rows li p', (e) => e.textContent)).toMatch(/^1 piece short of 1\. It is in .+, which is switched off\.$/);
    await other.goto(`${address}/pieces`);
    expect(await other.$eval('h1', (e) => e.textContent)).toBe('No pieces in use');

    // Taken off the list and brought back, it is still off.
    await page.evaluate(() => document.querySelector('details')!.setAttribute('open', ''));
    await page.click('#remove-60411-1');
    await page.waitForSelector('#undo');
    await page.click('#undo');
    await checked('false');
    expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1, use: false }]);

    await page.click('#use-60411-1');
    await checked('true');
    expect(await note()).toBe('You can now build Small Thing.');
    await page.click('[data-close]');
    expect(await page.$('.undo')).toBeNull();
    await page.click('#more-60411-1').catch(() => page.evaluate(() => document.getElementById('more-60411-1')!.click()));
    await page.waitForSelector('.undo');
    expect(await note()).toMatch(/^No new builds yet\. .* docs\/make-your-own\.md says how\.$/);
    expect(errors.filter((e) => !e.includes('404'))).toEqual([]);

    const own = { Origin: address, Host: new URL(address).host };
    expect(await send(own, 'set=60411-1&use=perhaps')).toBe(400);
    expect(await send(own, 'set=10281-1&use=no')).toBe(400);
  } finally {
    rmSync(join(folder, 'builds'), { recursive: true });
  }
});

it('shows a build whose report is from before it named the boxes, such as an old preview', async () => {
  shelve('small', 'Small Thing', '60411-1');
  try {
    const report = join(folder, 'builds', 'small', 'report.json');
    const { sets: _, ...old } = JSON.parse(readFileSync(report, 'utf8')) as Record<string, unknown>;
    writeFileSync(report, JSON.stringify(old));
    const { page } = await open('/');
    const waits = (): Promise<string> => page.$eval('.rows li p', (e) => e.textContent!);
    expect(await waits()).toBe('1 piece short of 1. We do not know which set has it.');
    // Your own sets are looked through all the same.
    mySets.put('60411-1', 1, false);
    await page.reload();
    expect(await waits()).toMatch(/^1 piece short of 1\. It is in .+, which is switched off\.$/);
    mySets.switch('60411-1', true);
    await page.reload();
    expect(await page.$eval('.spread .ready', (e) => e.textContent)).toBe('You have its one piece.');
    await page.goto(`${address}/builds/small`);
    expect(await page.$eval('h1', (e) => e.textContent)).toBe('Small Thing');
  } finally {
    rmSync(join(folder, 'builds'), { recursive: true });
  }
});

it('works without script', async () => {
  const { page } = await open('/sets?find=60411', false);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#add')]);
  expect(await page.$('#set-60411-1')).not.toBeNull();
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1 }]);
  expect(await page.$eval('.undo', (e) => e.textContent)).toContain('No new builds yet.');
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#use-60411-1')]);
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1, use: false }]);
});

it('says so when the catalog has no such set, and changes nothing', async () => {
  const { page } = await open('/sets?find=99999999');
  expect(await page.$eval('.note', (e) => e.textContent)).toContain('The catalog has no set 99999999.');
  const own = { Origin: address, Host: new URL(address).host };
  expect(await send(own, 'set=99999999-1&boxes=1')).toBe(400);
  expect(await send(own, 'set=60411-1&boxes=1000')).toBe(400);
  expect(await send(own, 'set=60411-1')).toBe(400);
  expect(existsSync(file)).toBe(false);
});

it('takes changes only from its own pages', async () => {
  const form = 'set=60411-1&boxes=1';
  const host = new URL(address).host;
  expect(await send({ Host: host, Origin: 'http://elsewhere.example' }, form)).toBe(403);
  expect(await send({ Host: host }, form)).toBe(403);
  // A name of someone else's that points at this computer.
  expect(await send({ Host: 'elsewhere.example', Origin: 'http://elsewhere.example' }, form)).toBe(403);
  expect(existsSync(file)).toBe(false);
  expect(await send({ Host: host, Origin: address }, form)).toBe(303);
});

it('leaves a damaged list as it is, and says which file it is', async () => {
  writeFileSync(file, '{"version": 1, "sets": [');
  const { page } = await open('/sets');
  expect(await page.$eval('.message', (e) => e.textContent)).toContain(file);
  expect(await send({ Host: new URL(address).host, Origin: address }, 'set=60411-1&boxes=1')).toBe(500);
});
