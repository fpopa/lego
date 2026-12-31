/**
 * The showcase page as it goes online, every file of it, for the tests of the file that imports this, and opened in Chrome.
 * The pictures are blank: drawing them takes minutes without a graphics chip.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { exportSite, type Exported } from '../../site/export.ts';
import { SitePictures, WIDTHS } from '../../site/pictures.ts';
import { serveSite } from '../../site/serve.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { ADDRESS, LEAD, REPO } from '../../site/settings.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { launchChrome } from '../../src/headless/chrome.ts';
import { SHELF } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';
import { closePages, openPage } from './pages.ts';

/** One white pixel. */
const PIXEL = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const blank = (widths: readonly number[]): Buffer[] => widths.map(() => PIXEL);

export class BlankPictures extends SitePictures {
  override opening = async (_: unknown, tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.openingTall : WIDTHS.opening);
  override share = async (): Promise<Buffer> => PIXEL;
  override pileOf = async (tall: boolean): Promise<Buffer[]> => blank(tall ? WIDTHS.pileTall : WIDTHS.pile);
  override set = async (): Promise<Buffer[]> => blank(WIDTHS.set);
  override pieces = async (kinds: readonly unknown[]): Promise<Buffer[]> => kinds.map(() => PIXEL);
  override photo = async (): Promise<Buffer[]> => blank(WIDTHS.photo);
  override growth = async (_: unknown, counts: readonly number[]): Promise<Buffer[][]> => counts.map(() => blank(WIDTHS.small));
  override small = async (_: unknown, shots: readonly unknown[]): Promise<Buffer[][]> => shots.map(() => blank(WIDTHS.small));
}

export const out = mkdtempSync(join(tmpdir(), 'lego-site-'));
/** Those that are on the page. */
export const builds = readdirSync(SHELF).filter((name) => JSON.parse(readFileSync(join(SHELF, name, 'about.json'), 'utf8')).website !== false).sort();
export const OFF = '10281-1';
export let exported: Exported;
let browser: Browser;
let server: Server;
export let address: string;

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

export async function open(path: string, script = true): Promise<{ page: Page; asked: string[]; errors: string[] }> {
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

/**
 * Opens every `parts`th build. Files of their own share them, side by side. The largest has taken 87 seconds without a graphics
 * chip: to go to the last page, the app looks at every step before it from four sides.
 */
export function opensBuilds(part: number, parts: number): void {
  const size = (name: string): number => statSync(join(SHELF, name, 'build.json')).size;
  const mine = builds.toSorted((a, b) => size(b) - size(a)).filter((_, i) => i % parts === part - 1);
  it.each(mine)('opens %s: its page, its steps with arrows, and the 3D view', async (name) => {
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
  }, 240_000);
}
