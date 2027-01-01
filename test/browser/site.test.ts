/** The showcase page as it goes online: every file of it, and opened in Chrome. The builds are opened in site-builds-*.test.ts. */
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, hostname, tmpdir, userInfo } from 'node:os';
import { join, posix } from 'node:path';
import { expect, it } from 'vitest';
import { buildsFor, exportSite, type Exported } from '../../site/export.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { ADDRESS, LEAD, REPO } from '../../site/settings.ts';
import { without, type Choice } from '../../site/choice.ts';
import { findShortages } from '../../src/checker/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { readShelf, SHELF } from '../../src/home/shelf.ts';
import { Stock } from '../../src/home/stock.ts';
import { HOST } from '../../site/posthog.ts';
import { address, BlankPictures, builds, exported, OFF, open, openOnline, out } from './exported-site.ts';

/** Kept off the page by its about.json: whether its sky has room to turn is calculated only. */
const KEPT_OFF = 'the-day-shift';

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

it('has ten builds, the whale first, and nothing of the one that is kept off', () => {
  expect(builds.length).toBe(10);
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
    expect(index).not.toMatch(/<script(?![^>]*visits)|class="switch"|Tap one/);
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
  expect([...exported.inScripts.visits].sort()).toEqual(['site/country.ts', 'site/posthog.ts', 'site/visits.ts']);
  expect([...exported.inScripts.choose].sort()).toEqual(['site/choice.ts', 'site/choose.ts']);
});

it('tells nothing about the computer it was made on, or whose it is', () => {
  const private_ = [homedir(), hostname(), ...(userInfo().username.length > 4 ? [`/${userInfo().username}/`] : [])];
  for (const file of exported.files.keys()) {
    if (/\.(?:webp|jpg|woff2|bin)$/.test(file)) continue;
    for (const word of private_) expect(read(file).includes(word), `${word} in ${file}`).toBe(false);
    // A license has to stay as it is, with the addresses its authors put into it.
    const text = file === 'licenses.txt' ? read(file).replace(readFileSync(join(import.meta.dirname, '../../node_modules/posthog-js/LICENSE'), 'utf8').trim(), '') : read(file);
    expect(text.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/g) ?? [], file).toEqual([]);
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

it('shows the first page without script, and every build on it', async () => {
  const { page, asked, errors } = await open('/', false);
  expect(await page.$$eval('.cards h2', (all) => all.length)).toBe(builds.length);
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => /build\.bin|viewer-.*\.js|choose/.test(url))).toEqual([]);
  // Of the other pages.
  expect(asked.filter((url) => /pictures\/(?:set-|fault-|takes-)|-growth-/.test(url))).toEqual([]);
  expect(errors).toEqual([]);
});

it('shows the day it was made in without script, on a small phone too', async () => {
  const { page, asked, errors } = await open('/made/', false);
  await page.setViewport({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const drawn = await page.$$eval('.bar', (all) => all.map((bar) => [...bar.children].map((i) => i.getBoundingClientRect()).filter((r) => r.width >= 3 && r.height > 30 && r.right <= bar.getBoundingClientRect().right + 1).length));
  expect(drawn).toEqual([5, 12]);
  expect(await page.$$eval('.of-the-night li', (all) => all.length)).toBe(4);
  expect(asked.filter((url) => !url.startsWith(address))).toEqual([]);
  expect(asked.filter((url) => /\.(?:js|bin|mp4)$/.test(url))).toEqual([]);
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

it('says why there are no steps without script, and what is wrong at an address that is not there', async () => {
  const { page } = await open(`/builds/${builds[0]}/steps`, false);
  expect(await page.$eval('.no-script', (e) => (e as HTMLElement).innerText)).toContain('needs JavaScript');
  expect(await page.$eval('.no-script', (e) => getComputedStyle(e).visibility)).toBe('visible');
  const lost = await open('/no/such/page');
  expect(await lost.page.$eval('h1', (e) => e.textContent)).toBe('There is nothing here');
});

it('has the counter of visits on every page, the steps of the builds too', () => {
  const pages = ending('.html');
  expect(pages).toContain('404.html');
  expect(pages).toContain(`builds/${builds[0]}/steps.html`);
  for (const page of pages) expect(read(page).match(/<script type="module" src="\/assets\/visits-\w+\.js"><\/script>/g), page).toHaveLength(1);
});

it.each(['/', `/builds/${builds[0]}/steps`, '/no/such/page'])('counts a visit of %s once at its own address, and keeps nothing', async (path) => {
  const { page, asked, errors, sent, kept } = await openOnline(path);
  await page.waitForRequest((r) => r.url().startsWith(HOST), { timeout: 30_000 }).catch(() => {});
  // Long enough for a second one, if there were any.
  await new Promise((done) => setTimeout(done, 1500));
  const events = await sent();
  expect(events.map((e) => [e.event, e.properties['$pathname'], e.properties['$cookieless_mode']])).toEqual([['$pageview', path, true]]);
  expect(asked.filter((url) => url.startsWith(HOST))).toHaveLength(1);
  expect(await kept()).toBe(0);
  expect(errors).toEqual([]);
});

it.each<[string, Parameters<typeof openOnline>[1], object]>([
  ['with its country', {}, { $geoip_country_code: 'RO', $geoip_country_name: 'Romania' }],
  ['without a country that is not known', { country: 'XX' }, {}],
  ['without a country when that cannot be had', { country: 'fails' }, {}],
  ['without a country when no answer comes', { country: 'silent' }, {}],
])('counts a visit and its links %s', async (_, how, country) => {
  const { page, errors, sent } = await openOnline('/', how);
  await page.evaluate(() => addEventListener('click', (e) => e.preventDefault()));
  await page.$eval(`a[href="${REPO}"]`, (a) => (a as HTMLElement).click());
  await page.waitForFunction(async () => (await (globalThis as unknown as { sentBodies: () => Promise<unknown[]> }).sentBodies()).length >= 2, { timeout: 30_000, polling: 200 });
  const geo = (await sent()).map((e) => [e.event, Object.fromEntries(Object.entries(e.properties).filter(([name]) => name.startsWith('$geoip') || name === '$ip'))]);
  expect(new Map(geo as [string, object][])).toEqual(new Map([['$pageview', country], ['link opened', country]]));
  expect(geo).toHaveLength(2);
  expect(errors).toEqual([]);
});

it('counts the links to the code that are opened, each once, and no other link', async () => {
  const { page, sent } = await openOnline('/');
  // Stays on the page, so that the next one can be opened.
  await page.evaluate(() => addEventListener('click', (e) => e.preventDefault()));
  for (const link of [`${REPO}/blob/main/docs/make-your-own.md`, REPO, 'https://www.ldraw.org', 'https://filippopa.com']) await page.$eval(`a[href="${link}"]`, (a) => (a as HTMLElement).click());
  await page.waitForFunction(async () => (await (globalThis as unknown as { sentBodies: () => Promise<unknown[]> }).sentBodies()).length >= 3, { timeout: 30_000, polling: 200 });
  await new Promise((done) => setTimeout(done, 1500));
  const code = REPO.replace('https://', '');
  expect((await sent()).filter((e) => e.event !== '$pageview').map((e) => [e.event, e.properties['link']])).toEqual([['link opened', `${code}/blob/main/docs/make-your-own.md`], ['link opened', code]]);
});

it.each(['lego-showcase.example.com', 'www.lego.filippopa.com', 'localhost'])('counts nothing at another address: %s', async (host) => {
  const { page, asked, errors } = await openOnline('/', { host });
  await page.$eval(`a[href="${REPO}"]`, (a) => {
    a.addEventListener('click', (e) => e.preventDefault());
    (a as HTMLElement).click();
  });
  // PostHog is fetched after three seconds at the latest.
  await new Promise((done) => setTimeout(done, 4500));
  expect(asked.some((url) => url.includes('/assets/visits-'))).toBe(true);
  expect(asked.filter((url) => !url.startsWith(`https://${host}/`) || url.includes('/assets/module'))).toEqual([]);
  expect(errors).toEqual([]);
});

it.each(['blocked', 'silent'] as const)('works the same when PostHog is %s', async (posthog) => {
  const { page, asked, errors, kept } = await openOnline(`/builds/${builds[0]}/`, { posthog });
  await page.waitForRequest((r) => r.url().startsWith(HOST), { timeout: 30_000 }).catch(() => {});
  expect(asked.some((url) => url.startsWith(HOST))).toBe(true);
  await page.click('.acts .go');
  await page.waitForFunction(() => document.body.dataset['mode'] === 'steps', { timeout: 60_000 });
  expect(await kept()).toBe(0);
  expect(errors).toEqual([]);
});
