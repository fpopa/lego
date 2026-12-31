/** The page with every piece, in Chrome, and the pictures it is made of. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser } from 'puppeteer-core';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { MySets } from '../../src/home/my-sets.ts';
import { TABLES } from '../../src/home/pictures.ts';
import { Places } from '../../src/home/places.ts';
import { placesOn } from '../../src/home/table.ts';
import { startHome } from '../../src/server/home.ts';
import { closePages, openPage, picturesBeside, picturesIn } from './pages.ts';

vi.mock(import('../../src/headless/chrome.ts'), async (original) => (await import('./samples.ts')).drawsLess(await original()));

const library = openLibrary();
const folder = mkdtempSync(join(tmpdir(), 'lego-pieces-'));
const mySets = new MySets(join(folder, 'sets.json'));
const pictures = picturesIn(folder, library);
let browser: Browser;
let server: ViteDevServer;
beforeAll(async () => {
  mySets.put('60411-1', 2);
  mySets.put('10281-1', 1);
  server = await startHome({ library, catalog: openCatalog(), mySets, places: new Places(join(folder, 'places.json')), shelf: join(folder, 'builds'), pictures: picturesBeside(folder, library), port: 5800, cache: 'test-pieces' });
  browser = await launchChrome();
});
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser.close();
  await server.close();
  rmSync(folder, { recursive: true });
});

it('knows where in the picture each piece lies', async () => {
  const [red, green, blue] = [4, 2, 1];
  const items = [red!, green!, blue!].map((color) => ({ part: '3020', color, count: 30 }));
  const file = await pictures.of(items, TABLES.wide);
  const places = placesOn(items, TABLES.wide, library, (part) => pictures.shapeOf(part));
  expect(places.map((p) => p.color).sort()).toEqual([1, 2, 4]);
  const page = await openPage(browser);
  const seen = await page.evaluate(
    async (jpeg, paths) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${jpeg}`;
      await image.decode();
      const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      const outlines = paths.map((d) => new Path2D(d));
      // Of all points with a strong color: the channel that leads, and whose outline they are in.
      const counts: Record<string, number> = {};
      for (let y = 0; y < image.height; y += 6) {
        for (let x = 0; x < image.width; x += 6) {
          const rgb = [...data.slice(4 * (y * image.width + x), 4 * (y * image.width + x) + 3)];
          if (Math.max(...rgb) - Math.min(...rgb) < 60) continue;
          const key = `${rgb.indexOf(Math.max(...rgb))} in ${outlines.findIndex((o) => context.isPointInPath(o, x / 2, y / 2))}`;
          counts[key] = (counts[key] ?? 0) + 1;
        }
      }
      return counts;
    },
    readFileSync(file).toString('base64'),
    [red, green, blue].map((color) => places.find((p) => p.color === color)!.path),
  );
  const total = Object.values(seen).reduce((a, b) => a + b);
  expect(total).toBeGreaterThan(1000);
  expect((seen['0 in 0']! + seen['1 in 1']! + seen['2 in 2']!) / total).toBeGreaterThan(0.99);
});

it('takes pictures of single pieces together, each its own', async () => {
  const files = await Promise.all([pictures.ofPiece('3020', 4), pictures.ofPiece('3020', 1), pictures.ofPiece('3001', 4), pictures.ofPiece('3020', 4, '#7cc0c4')]);
  expect(new Set(files.map((f) => readFileSync(f).toString('base64'))).size).toBe(4);
});

it('goes from all pieces to a color, to one piece, and back, and looks for words while they are typed', async () => {
  const page = await openPage(browser);
  await page.setViewport({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${server.resolvedUrls!.local[0]}pieces`, { waitUntil: 'domcontentloaded' });
  const title = (): Promise<string> => page.$eval('h1', (e) => e.textContent!);
  const until = (text: string): Promise<unknown> => page.waitForFunction((t) => document.querySelector('h1')!.textContent === t, {}, text);
  const all = await title();
  expect(all).toMatch(/^[\d,]+ pieces, in \d+ colors$/);
  // A mark that a reload would wipe out.
  await page.evaluate(() => void (document.documentElement.dataset['same'] = 'yes'));

  await page.evaluate(() => document.querySelector<HTMLElement>('.chips a[href$="color=4"]')!.click());
  await until('Red');
  expect(await page.$$eval('.veil', (v) => v.length)).toBe(2);
  await page.evaluate(() => document.querySelector<HTMLElement>('.tiles a')!.click());
  await page.waitForSelector('.one');
  expect(await page.$eval('.lead', (e) => e.textContent)).toMatch(/^\d+ in Red, from your sets: /);
  await page.goBack();
  await until('Red');
  await page.goBack();
  await until(all);

  // In the picture, a tap finds the piece under it.
  const at = await page.$eval('.table.wide a:last-of-type path', (element) => {
    const path = element as SVGPathElement;
    const { x, y, width, height } = path.getBBox();
    for (let i = 0; i < 400; i++) {
      const point = new DOMPoint(x + (((i % 20) + 0.5) * width) / 20, y + ((Math.floor(i / 20) + 0.5) * height) / 20);
      if (!path.isPointInFill(point)) continue;
      const { x: left, y: top } = point.matrixTransform(path.getScreenCTM()!);
      return { x: left, y: top, href: path.closest('a')!.getAttribute('href')! };
    }
    throw new Error('The outline has no inside');
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForSelector('.one');
  expect(page.url().endsWith(at.href)).toBe(true);
  await page.goBack();
  await until(all);

  await page.type('#words', 'red pla', { delay: 60 });
  await until('“red pla”');
  await page.type('#words', 'te');
  await until('“red plate”');
  expect(await page.evaluate(() => [document.activeElement!.id, document.querySelector<HTMLInputElement>('#words')!.value, document.documentElement.dataset['same']])).toEqual(['words', 'red plate', 'yes']);
  expect(errors).toEqual([]);
});
