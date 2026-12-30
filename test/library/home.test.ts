/** The home as a user has it: served, and opened in Chrome, with a list of sets of its own. */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import type { ViteDevServer } from 'vite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome, openPage } from '../../src/headless/chrome.ts';
import { Dismissed } from '../../src/home/dismissed.ts';
import { MySets } from '../../src/home/my-sets.ts';
import { Places } from '../../src/home/places.ts';
import { startHome } from '../../src/server/home.ts';

const folder = mkdtempSync(join(tmpdir(), 'lego-home-'));
const file = join(folder, 'sets.json');
const mySets = new MySets(file);
let server: ViteDevServer;
let browser: Browser;
let address: string;
beforeAll(async () => {
  server = await startHome({ library: openLibrary(), catalog: openCatalog(), mySets, places: new Places(join(folder, 'places.json')), dismissed: new Dismissed(join(folder, 'dismissed.json')), shelf: join(folder, 'builds'), port: 5500, cache: 'test-home' });
  address = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
  browser = await launchChrome();
});
beforeEach(() => rmSync(file, { force: true }));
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

it('works without script', async () => {
  const { page } = await open('/sets?find=60411', false);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#add')]);
  expect(await page.$('#set-60411-1')).not.toBeNull();
  expect(mySets.all()).toEqual([{ set: '60411-1', boxes: 1 }]);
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
