/**
 * The showcase page as it goes online, every file of it, for the tests of the file that imports this, and opened in Chrome.
 * The pictures are blank: drawing them takes minutes without a graphics chip.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Browser, HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { exportSite, type Exported } from '../../site/export.ts';
import { SitePictures, WIDTHS } from '../../site/pictures.ts';
import { HOST } from '../../site/posthog.ts';
import { serveSite } from '../../site/serve.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { ADDRESS, LEAD, REPO } from '../../site/settings.ts';
import worker from '../../site/worker.ts';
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

/** What PostHog is sent, as far as the tests look at it. */
export interface Sent {
  readonly event: string;
  readonly properties: Readonly<Record<string, unknown>>;
}

/**
 * Opens a page as if it were online at `host`, for somebody whose browser does not say that a program drives it: PostHog does not
 * count those. `country` is where Cloudflare says they are. Every request is answered here, and what slips past ends at a proxy that is not there, so nothing reaches PostHog.
 */
export async function openOnline(path: string, { host = new URL(ADDRESS).host, posthog = 'answers', country = 'RO' }: { host?: string; country?: 'RO' | 'XX' | 'fails' | 'silent'; posthog?: 'answers' | 'blocked' | 'silent' } = {}): Promise<{ page: Page; asked: string[]; errors: string[]; sent: () => Promise<Sent[]>; kept: () => Promise<number> }> {
  const context = await browser.createBrowserContext({ proxyServer: 'http://127.0.0.1:9' });
  const page = await context.newPage();
  const [asked, errors]: [string[], string[]] = [[], []];
  await page.setUserAgent({ userAgent: (await browser.userAgent()).replace('Headless', '') });
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    const bodies: Promise<number[]>[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (to, init) => {
      if (init?.body) bodies.push(new Response(init.body).arrayBuffer().then((b) => [...new Uint8Array(b)]));
      return real(to, init);
    };
    Object.assign(globalThis, { sentBodies: () => Promise.all(bodies) });
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  // Chrome itself notes a request that did not get through.
  page.on('console', (m) => void (m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())));
  await page.setRequestInterception(true);
  const answer = async (request: HTTPRequest): Promise<void> => {
    const url = new URL(request.url());
    if (/^(?:data|blob):$/.test(url.protocol)) return request.continue();
    asked.push(url.href);
    if (url.host === host && url.pathname === '/country') {
      if (country === 'silent') return;
      if (country === 'fails') return request.respond({ status: 429, body: 'Too many requests' });
      const answer = await worker.fetch(Object.assign(new Request(url), { cf: { country } }), { ASSETS: { fetch } });
      return request.respond({ status: answer.status, headers: Object.fromEntries(answer.headers), body: await answer.text() });
    }
    if (url.host === host) {
      const file = await fetch(address + url.pathname);
      const headers = Object.fromEntries([...file.headers].filter(([name]) => !/^content-(?:encoding|length)$/.test(name)));
      return request.respond({ status: file.status, headers, body: Buffer.from(await file.arrayBuffer()) });
    }
    if (url.origin !== HOST || posthog === 'blocked') return request.abort('blockedbyclient');
    if (posthog === 'answers') return request.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{"status":1}' });
  };
  // A page that is closed no longer takes an answer.
  page.on('request', (request) => void answer(request).catch(() => {}));
  await page.goto(`https://${host}${path}`, { waitUntil: 'load' });
  const sent = async (): Promise<Sent[]> => {
    const bodies = await page.evaluate(() => (globalThis as unknown as { sentBodies: () => Promise<number[][]> }).sentBodies());
    return bodies.flatMap((body) => {
      const bytes = Buffer.from(body);
      const told = JSON.parse((bytes[0] === 0x1f ? gunzipSync(bytes) : Buffer.from(bytes.toString(), 'base64')).toString()) as Sent | Sent[] | { batch: Sent[] };
      return 'batch' in told ? told.batch : told;
    });
  };
  const kept = async (): Promise<number> => (await context.cookies()).length + (await page.evaluate(async () => document.cookie.length + localStorage.length + sessionStorage.length + (await indexedDB.databases()).length));
  return { page, asked, errors, sent, kept };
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
