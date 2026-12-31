/** Records the pages of the site for the film, frame by frame: node film/record.ts --site <address> --out <folder>. Described in film/README.md. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Browser, Page } from 'puppeteer-core';
import { FIRST } from '../site/sets.ts';
import { openCatalog } from '../src/catalog/open.ts';
import { openLibrary } from '../src/data/folder.ts';
import { launchChrome, openPage } from '../src/headless/chrome.ts';
import { drawable, Pictures, TABLES } from '../src/home/pictures.ts';
import { Stock } from '../src/home/stock.ts';
import { fitsOnTable } from '../src/home/table.ts';
import { advance, begin, settle, stopClock, type Moves } from './clock.ts';

const SHAPES = ['wide', 'tall'] as const;
type Shape = (typeof SHAPES)[number];

const { values } = parseArgs({
  options: { site: { type: 'string' }, out: { type: 'string' }, only: { type: 'string', multiple: true }, shape: { type: 'string', multiple: true }, draft: { type: 'boolean', default: false } },
});
if (!values.site || !values.out) {
  console.error('Usage: node film/record.ts --site http://127.0.0.1:<port> --out <folder> [--shape wide|tall] [--only stills|street|whale] [--draft]');
  process.exit(2);
}
const site = values.site.replace(/\/$/, '');
const out = resolve(values.out);
/** A draft has a third of the frames and a quarter of the pixels. */
const FPS = values.draft ? 20 : 60;
const SCALE = values.draft ? 1 : 2;

// --- The film's own times, in milliseconds from the start of the shot ---
const film = readFileSync(join(import.meta.dirname, 'same_bricks.blood'), 'utf8');
const list = (name: string): number[] => {
  const found = new RegExp(`const ${name}: \\[u32; \\d+\\] = \\[([^\\]]*)\\]`).exec(film);
  if (!found) throw new Error(`same_bricks.blood has no list ${name}`);
  return found[1]!.split(',').map((n) => Number(n.trim().replace('u32', '')));
};
const [CUTS, STREET_PAGE, STREET_FROM, STREET_IN, WHALE_CLICK, WHALE_IN] = ['CUTS', 'STREET_PAGE', 'STREET_FROM', 'STREET_IN', 'WHALE_CLICK', 'WHALE_IN'].map(list) as [number[], number[], number[], number[], number[], number[]];
const [STREET_DONE] = list('STREET_DONE') as [number];
const [TURN, DRAG_FROM, DRAG_TO] = list('WHALE_TURN') as [number, number, number];
const length = (shot: number): number => CUTS[shot]! - CUTS[shot - 1]!;
const STREET = length(2);
const WHALE = length(5);

// --- The viewer's own times: src/app/stage.ts ---
const TRAVEL = 550;
const STAND = 700;
const MOVE = 900;

const POINTER = (width: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width * 1.25}" viewBox="0 0 24 30"><path d="M2 2v22l6-5.4 3.8 8.6 4-1.8-3.8-8.4H20z" fill="#16222c" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

const smooth = (t: number): number => t * t * (3 - 2 * t);
/** Softly from 0 to 1 and at one speed in between, the slowest that something can go. */
const steady = (t: number): number => (t < 0.2 ? 3.125 * t * t : t > 0.8 ? 1 - 3.125 * (1 - t) ** 2 : 1.25 * (t - 0.1));
const within = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** The time at which `smooth` gets to a share. */
const unsmooth = (share: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * share) / 3);

async function open(browser: Browser, path: string, width: number, height: number, scale: number, clock = false): Promise<Page> {
  const page = await openPage(browser);
  // Without a wish for less motion, whatever this computer is set to.
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  if (clock) await stopClock(page);
  await page.setViewport({ width, height, deviceScaleFactor: scale });
  await page.goto(site + path, { waitUntil: 'networkidle0' });
  return page;
}

/** One file per frame. What does not change is not drawn again. */
class Reel {
  readonly #folder: string;
  readonly #page: Page;
  #last: Uint8Array | undefined;
  #count = 0;

  constructor(name: string, page: Page) {
    this.#folder = join(out, name);
    this.#page = page;
    rmSync(this.#folder, { recursive: true, force: true });
    mkdirSync(this.#folder, { recursive: true });
  }

  async add(changed: boolean): Promise<void> {
    if (changed || !this.#last) this.#last = await this.#page.screenshot({ type: 'jpeg', quality: values.draft ? 85 : 96, optimizeForSpeed: true });
    writeFileSync(join(this.#folder, `${String(this.#count++).padStart(4, '0')}.jpg`), this.#last);
  }
}

/** The pile, larger than the site has it, for coming close: the same picture, drawn by the same code. */
async function largePile(shape: Shape): Promise<Buffer> {
  const pictures = new Pictures(openLibrary());
  const pile = drawable(new Stock(openLibrary(), openCatalog()).all(FIRST)).filter(({ part }) => fitsOnTable(pictures.shapeOf(part)));
  const look = TABLES[shape];
  const by = shape === 'wide' ? 1.6 : 1.4;
  return readFileSync(await pictures.of(pile, { ...look, width: Math.round(look.width * by), height: Math.round(look.height * by) }));
}

async function stills(browser: Browser, shape: Shape): Promise<void> {
  const wide = shape === 'wide';
  const large = await largePile(shape);
  const page = await openPage(browser);
  await page.setViewport({ width: wide ? 1600 : 540, height: wide ? 900 : 1300, deviceScaleFactor: wide ? 2 : 2.8 });
  await page.setRequestInterception(true);
  page.on('request', (r) => void (/\/pictures\/pile-/.test(r.url()) ? r.respond({ contentType: 'image/jpeg', body: large }) : r.continue()));
  await page.goto(`${site}/sets/`, { waitUntil: 'networkidle0' });
  await page.addStyleTag({ content: '* { transition: none !important; }' });
  const box = await page.evaluate((w) => {
    const top = w ? document.querySelector('.pile header')!.getBoundingClientRect().top - 20 : document.querySelector('.pile fieldset label')!.getBoundingClientRect().top - 24;
    const table = document.querySelector('.pile .table')!.getBoundingClientRect();
    const pill = document.querySelector('.pile label:has([value="five-and-a-half"])')!.getBoundingClientRect();
    return { clip: { x: 0, y: top + scrollY, width: innerWidth, height: table.bottom - top }, table: table.top - top, pill: [pill.right, pill.top - top, pill.height] };
  }, wide);
  console.log(shape, 'sets page', JSON.stringify(box));
  const shoot = (name: string): Promise<unknown> => page.screenshot({ path: `${join(out, `${shape}-${name}`)}.png`, clip: box.clip, captureBeyondViewport: true });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => undefined))));
  await shoot('all');
  await page.evaluate(() => document.querySelector<HTMLElement>('.pile input[value="five-and-a-half"]')!.click());
  await new Promise((r) => setTimeout(r, 800));
  await shoot('picked');
  await page.close();

  const home = await open(browser, '/', wide ? 1440 : 500, wide ? 810 : 625, wide ? 1.4 : 2.25);
  await home.screenshot({ path: join(out, `${shape}-home.png`) as `${string}.png` });
  await home.close();

  const nine = await open(browser, '/', wide ? 1440 : 820, 1000, wide ? 1.1 : 1.4);
  const clip = await nine.evaluate(async () => {
    for (const i of document.images) i.loading = 'eager';
    await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
    const all = [...document.querySelectorAll('a[href*="steps"]')].map((a) => a.closest('article, li')!.getBoundingClientRect());
    const top = Math.min(...all.map((r) => r.top));
    return { x: 0, y: top + scrollY, width: innerWidth, height: Math.max(...all.map((r) => r.bottom)) - top };
  });
  console.log(shape, 'nine builds', JSON.stringify(clip));
  await nine.screenshot({ path: join(out, `${shape}-nine.png`) as `${string}.png`, clip, captureBeyondViewport: true });

  // The pictures that no page has as they are needed: the cover, the pointer, and what lies around a page.
  await nine.goto('about:blank');
  const [w, h] = wide ? [1920, 1080] : [1080, 1350];
  const [x, y, width, height, radius] = wide ? [720, 176, 1160, 728, '26px'] : [30, 292, 1020, 1058, '26px 26px 0 0'];
  await nine.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  // The ground with the page's shadow on it, and a hole where the page is.
  const [r, right, bottom] = [26, x + width, y + height];
  const low = wide ? r : 0;
  const hole = `M${x + r} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}V${bottom - low}${low ? `A${r} ${r} 0 0 1 ${right - r} ${bottom}H${x + r}A${r} ${r} 0 0 1 ${x} ${bottom - r}` : `H${x}`}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  await nine.setContent(`<body style="margin:0"><div style="position:relative;width:${w}px;height:${h}px;overflow:hidden;background:#f3d08a;clip-path:path(evenodd,'M0 0H${w}V${h}H0Z${hole}')"><div style="position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px;border-radius:${radius};box-shadow:0 30px 80px #16222c40"></div></div>`);
  await nine.screenshot({ path: join(out, `${shape}-around.png`) as `${string}.png`, omitBackground: true });
  await nine.setViewport({ width: 96, height: 120, deviceScaleFactor: 1 });
  await nine.setContent(`<body style="margin:0">${POINTER(96)}`);
  await nine.screenshot({ path: join(out, 'pointer.png') as `${string}.png`, omitBackground: true });
  await nine.setViewport({ width: 2000, height: 1500, deviceScaleFactor: 1 });
  await nine.setContent(`<body style="margin:0"><img style="display:block" src="data:image/webp;base64,${Buffer.from(await (await fetch(`${site}/pictures/whale-cover-2000.webp`)).arrayBuffer()).toString('base64')}">`);
  await nine.evaluate(() => document.images[0]!.decode());
  await nine.screenshot({ path: join(out, 'cover.png') as `${string}.png` });
  await nine.close();
}

/** Opens a page of instructions, with everything that it still has to load. */
async function viewer(browser: Browser, build: string, page: number, width: number, height: number): Promise<Page> {
  const tab = await open(browser, `/builds/${build}/steps#${page}`, width, height, SCALE, true);
  await tab.waitForFunction(() => document.body.dataset['ways'] === 'ready', { polling: 100, timeout: 30_000 });
  await settle(tab);
  return tab;
}

const STILL: Moves = { camera: false, pieces: false };

/** The viewer's clock while one of its pages plays in the film's time: the camera first, then the new pieces, ever faster, until they are in. */
function playing(t: number, from: number, to: number, { camera, pieces }: Moves): number {
  const share = within(t, from, to);
  if (!pieces) return camera ? TRAVEL * share : 0;
  const turn = camera ? 0.5 : 0.15;
  if (share < turn) return camera ? (TRAVEL * share) / turn : 0;
  return STAND + (camera ? TRAVEL : 0) + MOVE * unsmooth(within(share, turn, 1) ** 1.8) + (share === 1 ? 1 : 0);
}

/** The street grows. Without the viewer's buttons and box, which would be too small to read here; the film says the page's number instead. */
async function street(browser: Browser, shape: Shape): Promise<void> {
  // Wider and higher than the film, which leaves out what is too much on the right and below: so the street stands clear of the words.
  const [width, height] = shape === 'wide' ? [1560, 810] : [640, 850];
  const tab = await viewer(browser, 'five-and-a-half', STREET_PAGE[0]!, width, height);
  await tab.addStyleTag({ content: 'body *:not(canvas) { visibility: hidden !important; } canvas#view { visibility: visible !important; }' });
  const reel = new Reel(`${shape}-street`, tab);
  let at = 0;
  let clock = 0;
  let done = false;
  let moves = STILL;
  for (let frame = 0; frame < (STREET / 1000) * FPS; frame++) {
    const t = (frame * 1000) / FPS;
    let opened = false;
    if (at + 1 < STREET_PAGE.length && t >= STREET_FROM[at + 1]!) {
      await go(tab, `#${STREET_PAGE[++at]}`);
      [clock, moves, opened] = [0, await begin(tab), true];
      // The camera is there at once: were it to travel while a house comes down, the small lines of both would flash.
      if (moves.camera) {
        await advance(tab, TRAVEL);
        moves = { ...moves, camera: false };
      }
    }
    if (!done && t >= STREET_DONE) {
      await go(tab, '#3d');
      [clock, moves, opened, done] = [0, await begin(tab), true, true];
    }
    const next = done ? playing(t, STREET_DONE, STREET_DONE + 700, moves) : at === 0 ? 0 : playing(t, STREET_FROM[at]!, STREET_IN[at]!, moves);
    const goesOn = next > clock;
    if (goesOn) await advance(tab, next - clock);
    clock = Math.max(clock, next);
    await reel.add(opened || goesOn);
  }
  await tab.close();
}

async function go(tab: Page, hash: string): Promise<void> {
  await tab.evaluate((h) => new Promise<void>((done) => {
    addEventListener('hashchange', () => setTimeout(done, 60), { once: true });
    location.hash = h;
  }), hash);
}

/** The whale: Next, Next, Next, then a cut to the 3D view, and around to its other side. */
async function whale(browser: Browser, shape: Shape): Promise<void> {
  const wide = shape === 'wide';
  const [width, height] = wide ? [1180, 740] : [760, 788];
  const [first] = list('WHALE_PAGE') as [number];
  const tab = await viewer(browser, 'whale', first, width, height);
  // Once through, so that the pictures in the box of parts are there when they are needed.
  for (let i = WHALE_CLICK.length; i >= 0; i--) {
    await go(tab, `#${first + i}`);
    await settle(tab);
    await new Promise((r) => setTimeout(r, 300));
  }
  await settle(tab);
  const size = wide ? 30 : 42;
  await tab.evaluate((svg) => {
    const pointer = document.createElement('div');
    pointer.id = 'pointer';
    pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;transform-origin:0 0;filter:drop-shadow(0 2px 3px #0005)';
    pointer.innerHTML = svg;
    document.body.append(pointer);
  }, POINTER(size));
  const button = await tab.evaluate(() => {
    const r = document.getElementById('next')!.getBoundingClientRect();
    return [r.x + r.width * 0.62, r.y + r.height * 0.6] as [number, number];
  });
  // Once around takes a way as long as the view is high. In the tall film the whale is larger, and has to turn more slowly not to flash.
  const way = height * (wide ? 0.4 : 0.25);
  const y = height * (wide ? 0.62 : 0.6);
  const [grab, leave] = [[width / 2 + way / 2, y], [width / 2 - way / 2, y]] as [[number, number], [number, number]];
  const route: [number, [number, number]][] = [[0, [button[0] - (wide ? 90 : 60), button[1] - 120]], [WHALE_CLICK[0]! - 80, button], [TURN - 1, button], [TURN, grab]];
  const pointerAt = (t: number): [number, number] => {
    if (t >= DRAG_FROM) {
      const s = steady(within(t, DRAG_FROM, DRAG_TO));
      return [grab[0] + (leave[0] - grab[0]) * s, y];
    }
    const i = route.findLastIndex(([at]) => at <= t);
    const [from, a] = route[i]!;
    const [to, b] = route[i + 1] ?? [from + 1, a];
    const s = smooth(within(t, from, to));
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
  };
  const reel = new Reel(`${shape}-whale`, tab);
  let [clicked, clock, cut, down, released, moves] = [0, 0, false, false, false, STILL];
  let before = '';
  for (let frame = 0; frame < (WHALE / 1000) * FPS; frame++) {
    const t = (frame * 1000) / FPS;
    const [px, py] = pointerAt(t);
    let opened = false;
    const near = Math.min(...WHALE_CLICK.map((p) => Math.abs(t - p)));
    const press = t >= DRAG_FROM ? 1 - within(t, DRAG_TO, DRAG_TO + 100) : 1 - within(near, 0, 110);
    await tab.mouse.move(px, py);
    if (t >= DRAG_FROM && !down) {
      await tab.mouse.down();
      down = true;
    }
    if (down && !released && t > DRAG_TO + 20) {
      await tab.mouse.up();
      released = true;
    }
    if (clicked < WHALE_CLICK.length && t >= WHALE_CLICK[clicked]!) {
      await tab.mouse.click(px, py);
      await new Promise((r) => setTimeout(r, 60));
      [clicked, clock, moves, opened] = [clicked + 1, 0, await begin(tab), true];
    }
    if (!cut && t >= TURN) {
      await tab.evaluate(() => document.getElementById('mode-3d')!.click());
      await settle(tab);
      [cut, clock, opened] = [true, TRAVEL, true];
    }
    const pointer = `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px) scale(${(1 - 0.14 * press).toFixed(3)})`;
    await tab.evaluate((p) => void (document.getElementById('pointer')!.style.transform = p), pointer);
    // Between two clicks the viewer has less time than it takes for itself, so it goes faster here.
    const next = t >= TURN ? TRAVEL + t - DRAG_FROM : clicked === 0 ? 0 : playing(t, WHALE_CLICK[clicked - 1]!, WHALE_IN[clicked - 1]!, moves);
    // The turn begins with the pointer's first step, not with the press.
    const goesOn = next > clock && !(down && Math.abs(px - grab[0]) < 2);
    if (goesOn) await advance(tab, next - clock);
    clock = Math.max(clock, next);
    await reel.add(opened || goesOn || pointer !== before);
    before = pointer;
  }
  await tab.close();
}

mkdirSync(out, { recursive: true });
const parts = { stills, street, whale };
for (const shape of SHAPES.filter((s) => !values.shape || values.shape.includes(s))) {
  for (const [name, record] of Object.entries(parts)) {
    if (values.only && !values.only.includes(name)) continue;
    const start = Date.now();
    const browser = await launchChrome();
    try {
      await record(browser, shape);
    } finally {
      await browser.close();
    }
    console.log(`${shape} ${name}: ${((Date.now() - start) / 1000).toFixed(0)} s`);
  }
}
