/** The app as a user has it: served, and opened in Chrome. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import type { Stage } from '../../src/app/stage.ts';
import { dataFolder, openLibrary } from '../../src/data/folder.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { startApp } from '../../src/server/app.ts';
import { closePages, openPage } from './pages.ts';

declare const stage: Stage;

const library = openLibrary();
const folder = mkdtempSync(join(tmpdir(), 'lego-app-'));
const servers: ViteDevServer[] = [];
let browser: Browser;
beforeAll(async () => void (browser = await launchChrome()));
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser.close();
  for (const s of servers) await s.close();
  rmSync(folder, { recursive: true });
});

async function serve(file: string): Promise<string> {
  const server = await startApp({ file, library, port: 5400, cache: 'test-app' });
  servers.push(server);
  return server.resolvedUrls!.local[0]!;
}

function write(name: string, build: unknown): string {
  const file = join(folder, name);
  writeFileSync(file, JSON.stringify(build));
  return file;
}

async function open(url: string, asUsed = false): Promise<{ page: Page; errors: string[] }> {
  const page = await openPage(browser, { asUsed });
  await page.setViewport({ width: 480, height: 320 });
  const errors: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => 'stage' in globalThis);
  return { page, errors };
}

const text = (page: Page, id: string): Promise<string> => page.$eval(`#${id}`, (e) => (e as HTMLElement).innerText);

it('pages through the cottage, with its sub-assemblies, to the 3D view', async () => {
  const { page, errors } = await open(await serve(join(import.meta.dirname, '../../examples/cottage.json')), true);
  expect(await text(page, 'progress-text')).toBe('1 of 15');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  expect([await text(page, 'number'), await text(page, 'step-title'), await text(page, 'copies')]).toEqual(['7', 'Flower', 'Make 3']);
  expect(await page.$$eval('#items li', (all) => all.map((e) => [...e.querySelectorAll('strong, span, .color')].map((x) => x.textContent)))).toEqual([
    ['3×', '1 × 1', 'Bright Green'],
    ['3×', '1 × 1', 'Red'],
  ]);
  await page.waitForFunction(() => [...document.querySelectorAll('#items img')].every((i) => (i as HTMLImageElement).naturalWidth > 0));
  await page.click('#back');
  expect(await text(page, 'step-title')).toBe('Ridge and chimney');
  await page.keyboard.press('End');
  await page.click('#next');
  expect(await page.evaluate(() => [location.hash, document.body.dataset['mode']])).toEqual(['#3d', '3d']);
  expect(await text(page, 'show-credits')).toBe('Credits');
  // A shader that does not compile only logs.
  expect(errors).toEqual([]);
});

it('says which piece to take when it looks different from the picture', async () => {
  const add = [{ id: 'torso', part: '76382', color: 15, yours: { part: 'torso-pr1', look: 'a rain coat', hands: 14 }, position: [0, 0, 0] }];
  const { page, errors } = await open(await serve(write('worn.json', { format: 'brick-build', version: 1, title: 'Worn', description: '', steps: [{ add }] })));
  expect(await page.$$eval('#items li', (all) => all.map((e) => (e as HTMLElement).innerText.split('\n').filter(Boolean)))).toEqual([['1×', 'White', 'Yours has a rain coat']]);
  await page.waitForFunction(() => [...document.querySelectorAll('#items img')].every((i) => (i as HTMLImageElement).naturalWidth > 0));
  expect(errors).toEqual([]);
});

it('turns the camera for a piece that the build hides, and only then', async () => {
  const wall = [0, 1, 2].map((i) => ({ id: `wall-${i}`, part: '3001', color: 4, position: [0, -24 * i, 0] }));
  const steps = [
    { add: wall },
    { add: [{ id: 'top', part: '3001', color: 1, position: [0, -72, 0] }] },
    // Low, and right behind: the back is at +z.
    { add: [{ id: 'behind', part: '3005', color: 14, position: [-10, 0, 30] }] },
  ];
  const { page } = await open(await serve(write('hidden.json', { format: 'brick-build', version: 1, title: 'Hidden', description: '', steps })));
  const sides: number[] = [];
  for (const _ of steps) {
    await page.waitForFunction(() => !stage.travels);
    sides.push(await page.evaluate(() => Math.round(stage.orbit.azimuth + 360) % 360));
    await page.keyboard.press('ArrowRight');
  }
  expect(sides.slice(0, 2)).toEqual([35, 35]);
  expect([145, 215]).toContain(sides[2]);
});

it('says what is wrong with a build file, and serves nothing but the app', async () => {
  const url = await serve(write('broken.json', { format: 'brick-build', version: 1, title: 'Broken', description: '', steps: [{ add: [{ id: 'a', part: 'nope', color: 4, position: [0, 0, 0] }] }] }));
  const data = await fetch(`${url}build.bin`);
  expect([data.status, await data.text()]).toEqual([422, expect.stringContaining('steps[0].add[0].part: LDraw has no part "nope"')]);
  const library = await fetch(`${url}@fs${join(dataFolder(), 'manifest.json')}`);
  expect(library.status).toBe(403);
});

/** Two steps: a brick with a stud on its side, and a round plate on that stud. */
const LAMP = {
  format: 'brick-build', version: 1, title: 'Lamp', description: '',
  steps: [
    { add: [{ id: 'holder', part: '87087', color: 19, position: [0, 0, 0] }] },
    { add: [{ id: 'lamp', part: '6141', color: 46, position: [0, 10, -18], rotation: [1, 0, 0, 0, 0, -1, 0, 1, 0] }] },
  ],
};

it('shows a piece from the side going in, once and again on request, and not to those who want less motion', async () => {
  const url = await serve(write('lamp.json', LAMP));
  const { page, errors } = await open(url);
  await page.waitForFunction(() => document.body.dataset['ways'] === 'ready');
  const plays = () => page.evaluate(() => stage.plays);
  const replayHidden = () => page.$eval('#replay', (e) => (e as HTMLElement).hidden);
  for (const [motion, moves] of [['no-preference', true], ['reduce', false]] as const) {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]);
    await page.keyboard.press('Home');
    expect([await plays(), await replayHidden()]).toEqual([false, true]);
    await page.keyboard.press('ArrowRight');
    expect([await plays(), await replayHidden()]).toEqual([moves, false]);
    await page.waitForFunction(() => stage.finished && !stage.plays);
    await page.click('#replay');
    expect(await plays()).toBe(moves);
  }
  expect(errors).toEqual([]);
});

it('says that new pieces are hidden, and shows them from the other side on request', async () => {
  // Twelve in front, so the camera stays there, and one low behind the wall.
  const wall = [0, 1, 2, 3].map((i) => ({ id: `wall-${i}`, part: '3010', color: 15, position: [0, -24 * i, 0] }));
  const front = Array.from({ length: 12 }, (_, i) => ({ id: `front-${i}`, part: '3005', color: 15, position: [-110 + 20 * i, 0, -60] }));
  const steps = [{ add: wall }, { add: [...front, { id: 'behind', part: '3005', color: 15, position: [0, 0, 30] }] }];
  const { page } = await open(await serve(write('behind.json', { ...LAMP, title: 'Behind', steps })));
  await page.keyboard.press('ArrowRight');
  expect(await text(page, 'hidden-text')).toBe('1 new piece is hidden here');
  const before = await page.evaluate(() => stage.orbit.azimuth);
  await page.click('#look');
  await page.waitForFunction(() => !stage.travels);
  expect(await text(page, 'look')).toBe('Turn back');
  expect(Math.abs((await page.evaluate(() => stage.orbit.azimuth)) - before)).toBeGreaterThan(60);
});

it('makes the parts box wider rather than let many kinds of part scroll', async () => {
  const colors = [0, 1, 2, 4, 5, 6, 7, 8, 14, 15, 19, 25, 27, 28, 70, 71, 72, 73, 84, 85];
  const add = colors.map((color, i) => ({ id: `b${i}`, part: '3001', color, position: [0, -24 * i, 0] }));
  const steps = [{ add: add.slice(0, 1) }, { add: add.slice(1) }];
  const { page } = await open(await serve(write('many.json', { ...LAMP, title: 'Many', steps })));
  await page.setViewport({ width: 1440, height: 900 });
  const box = () => page.$eval('#items', (e) => ({ width: e.clientWidth, height: e.scrollHeight, scrolls: e.scrollHeight > e.clientHeight + 1 }));
  const few = await box();
  await page.keyboard.press('ArrowRight');
  const many = await box();
  expect([few.scrolls, many.scrolls]).toEqual([false, false]);
  expect(many.width).toBeGreaterThan(few.width);
  // Nothing moves when the pictures arrive.
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('#items img')].every((i) => i.src.startsWith('blob:') && i.complete));
  expect(await box()).toEqual(many);
  await page.keyboard.press('ArrowLeft');
  expect((await box()).width).toBe(few.width);
});
