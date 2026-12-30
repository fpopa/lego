/** Serves the home: your sets, and the builds that they suffice for, on this computer only. Node only. */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Plugin, ViteDevServer } from 'vite';
import { bookletPages } from '../app/booklet.ts';
import { DATA_PATH, WAYS_PATH } from '../app/data.ts';
import { colorName } from '../app/labels.ts';
import type { SetInfo } from '../catalog/contents.ts';
import { picturesOf } from '../home/about.ts';
import { buildPage, buildsPage, type BuildOnPage, type ColorShare, type Owned } from '../home/builds-page.ts';
import type { Html } from '../home/html.ts';
import { isColored, rankOf } from '../home/layout.ts';
import { lookUp, MySets, type MySet } from '../home/my-sets.ts';
import { drawable, PIECE, Pictures, RAINBOW } from '../home/pictures.ts';
import { Places } from '../home/places.ts';
import { setsPage, type ShownSet } from '../home/sets-page.ts';
import { messagePage } from '../home/shell.ts';
import { readShelf, SHELF, type Shelf, type ShownBuild } from '../home/shelf.ts';
import { Stock } from '../home/stock.ts';
import type { Library } from '../ldraw/library.ts';
import { BuildAnswers } from './app.ts';
import { serve, type ServeOptions } from './serve.ts';

export interface HomeOptions extends ServeOptions {
  readonly library: Library;
  readonly catalog: DatabaseSync;
  readonly mySets?: MySets;
  readonly places?: Places;
  /** The folder with the builds. */
  readonly shelf?: string;
}

export function startHome({ library, catalog, mySets = new MySets(), places = new Places(), shelf = SHELF, ...options }: HomeOptions): Promise<ViteDevServer> {
  return serve(homePages(library, new Stock(library, catalog), mySets, places, resolve(shelf)), options);
}

/** Longer than this, LDU, and a piece would leave no room for the others in the picture of all. */
const LARGEST = 400;

function homePages(library: Library, stock: Stock, mySets: MySets, places: Places, folder: string): Plugin {
  const { contents } = stock;
  const pictures = new Pictures(library);
  const answers = new BuildAnswers(library);

  let said = '';
  /** Read each time, so that a new build is there after a reload. What is kept back is said in the terminal, once. */
  const shelf = (): Shelf => {
    const read = readShelf(folder, library);
    const kept = read.kept.map(({ name, why }) => `Not shown: ${join(folder, name)}: ${why}`).join('\n');
    if (kept !== said && kept !== '') console.warn(kept);
    said = kept;
    return read;
  };
  const buildNamed = (name: string): ShownBuild => {
    const build = shelf().shown.find((b) => b.name === name);
    if (!build) throw new Refused(404, `There is no build "${name}" that is ready to be shown.`);
    return build;
  };

  const ownedOf = (sets: readonly MySet[]): Owned => ({ sets: sets.length, pieces: stock.all(sets).pieces.count });
  const nameOf = (code: number): string => colorName(library.colors.get(code)!.name);
  const onPage = ({ name, build, pieces, about }: ShownBuild, sets: readonly MySet[]): BuildOnPage => {
    const counts = new Map<number, number>();
    for (const { color } of pieces) counts.set(color, (counts.get(color) ?? 0) + 1);
    const colors = [...counts].map(([code, count]): ColorShare => ({ value: library.colors.get(code)!.value, name: nameOf(code), count }));
    const missing = stock.shortages(pieces, sets).map(({ part, color, there, users, leftOver }) => ({
      part,
      color,
      name: library.info(part).name.replace(/\s+/g, ' '),
      colorName: nameOf(color),
      needed: users.length,
      there,
      instead: leftOver.filter((l) => l.count >= users.length - there).map((l) => nameOf(l.color)),
    }));
    const steps = bookletPages(build).length;
    const step = places.of(name, steps);
    return { name, title: build.title, about, pieces: pieces.length, colors: colors.sort((a, b) => rankOf(a.value) - rankOf(b.value)), missing, steps, ...(step !== undefined && { step }) };
  };

  const setShown = (info: SetInfo, boxes: number): ShownSet => {
    const box = stock.box(info.set);
    const drawn = drawable(box).reduce((sum, { count }) => sum + count, 0);
    return { ...info, boxes, pieces: box.pieces.count, undrawn: box.pieces.count - drawn };
  };

  const sets = (query: URLSearchParams): Html => {
    const known: ShownSet[] = [];
    const unknown: { set: string; boxes: number }[] = [];
    for (const mine of mySets.all()) {
      const info = contents.find(mine.set);
      if (info) known.unshift(setShown(info, mine.boxes));
      else unknown.push(mine);
    }
    const typed = query.get('find');
    const answer = typed === null ? undefined : lookUp(typed, contents);
    const [gone, had] = [contents.find(query.get('removed') ?? ''), Number(query.get('had'))];
    return setsPage({
      sets: known,
      unknown,
      ...(answer && { search: { typed: typed!, answer: answer.found ? { ...answer, shown: setShown(answer.set, 0) } : answer } }),
      ...(gone && had > 0 && { removed: { set: gone.set, name: gone.name, boxes: had } }),
    });
  };

  const putSet = (form: URLSearchParams): string => {
    const [set, count, had] = [form.get('set') ?? '', Number(form.get('boxes') || NaN), Number(form.get('had'))];
    // Whatever is on the list already can be taken off it, also when the catalog lost it.
    if (count > 0 && contents.find(set)?.set !== set) throw new Refused(400, `The catalog has no set ${set}.`);
    try {
      mySets.put(set, count);
    } catch (error) {
      throw error instanceof RangeError ? new Refused(400, `${error.message}.`) : error;
    }
    return count === 0 ? `/sets?removed=${encodeURIComponent(set)}&had=${had}` : `/sets#set-${encodeURIComponent(set)}`;
  };

  /** The address of a picture, or of a file with it. */
  const pictureAt = async (path: string, query: URLSearchParams): Promise<string | undefined> => {
    if (path === '/pictures/colors.png') {
      const fits = (part: string): boolean => {
        const { min, max } = library.geometry(part).bounds;
        return Math.max(max[0] - min[0], max[2] - min[2]) <= LARGEST;
      };
      const items = drawable(stock.all(mySets.all())).filter((l) => isColored(library.colors.get(l.color)!.value) && fits(l.part));
      if (items.length === 0) throw new Refused(404, 'There are no colored pieces in your sets.');
      return pictures.of(items, RAINBOW);
    }
    const set = /^\/pictures\/sets\/([\w.-]+)\.png$/.exec(path)?.[1];
    if (set !== undefined) {
      if (contents.find(set)?.set !== set) throw new Refused(404, `The catalog has no set ${set}.`);
      return pictures.of(drawable(stock.box(set)));
    }
    const [, part, color] = /^\/pictures\/pieces\/([a-z0-9_-]+)\/(\d+)\.png$/.exec(path) ?? [];
    if (part === undefined) return undefined;
    if (!library.hasPart(part) || !library.hasColor(Number(color))) throw new Refused(404, `There is no piece ${part} in color ${color}.`);
    return pictures.of([{ part, color: Number(color), count: 1 }], { ...PIECE, page: buildNamed(query.get('for') ?? '').about.page });
  };

  const answer = async (server: ViteDevServer, request: IncomingMessage, response: ServerResponse, next: () => void): Promise<void> => {
    const { pathname: path, searchParams: query } = new URL(request.url ?? '/', 'http://home');
    const [, name, rest] = /^\/builds\/([^/]+)(?:\/(.*))?$/.exec(path) ?? [];
    if (request.method === 'POST') {
      // A page of another site could send this too: browsers say where it comes from.
      if (request.headers.origin !== `http://${request.headers.host}`) throw new Refused(403, 'This did not come from a page of this app.');
      const form = new URLSearchParams(await bodyOf(request));
      if (path === '/sets') return void response.writeHead(303, { Location: putSet(form) }).end();
      if (name === undefined || rest !== 'place') throw new Refused(404, `There is nothing at ${path}.`);
      const steps = bookletPages(buildNamed(name).build).length;
      const step = Number(form.get('step'));
      if (Number(form.get('of')) !== steps || !Number.isInteger(step) || step < 1 || step > steps) throw new Refused(400, 'There is no such step.');
      places.put(name, { step, of: steps });
      return void response.writeHead(204).end();
    }
    if (path === '/') {
      const mine = mySets.all();
      return reply(response, 200, buildsPage(shelf().shown.map((b) => onPage(b, mine)), ownedOf(mine)));
    }
    if (path === '/sets') return reply(response, 200, sets(query));
    if (name !== undefined) {
      const found = buildNamed(name);
      const mine = mySets.all();
      if (rest === undefined || rest === '') {
        const boxes = stock.boxesFor(found.pieces, mine).map((b) => ({ ...b, set: b.set.replace(/-1$/, ''), name: contents.find(b.set)!.name }));
        return reply(response, 200, buildPage({ ...onPage(found, mine), boxes, checked: found.report.checked }, ownedOf(mine)));
      }
      if (rest === 'steps') {
        const file = readFileSync(join(server.config.root, 'index.html'), 'utf8');
        const step = places.of(name, bookletPages(found.build).length);
        const page = await server.transformIndexHtml(path, step === undefined ? file : file.replace('<body ', `<body data-place="${step}" `));
        return void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page);
      }
      if (rest === DATA_PATH || rest === WAYS_PATH) return answers.send(response, rest, found.build);
      if (picturesOf(found.about).some(({ file }) => file === rest)) return sendPicture(response, join(folder, name, rest), 'image/jpeg');
      throw new Refused(404, `There is nothing at ${path}.`);
    }
    const picture = await pictureAt(path, query);
    if (picture === undefined) next();
    else sendPicture(response, picture, 'image/png');
  };

  return {
    name: 'home',
    buildEnd: () => answers.stop(),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        answer(server, request, response, next).catch((error: unknown) => {
          const { message } = error as Error;
          if (!(error instanceof Refused)) console.error(error);
          reply(response, error instanceof Refused ? error.status : 500, messagePage(error instanceof Refused && error.status === 404 ? 'Not here' : 'That did not work', message));
        });
      });
    },
  };
}

function sendPicture(response: ServerResponse, file: string, type: string): void {
  response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(readFileSync(file));
}

class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function reply(response: ServerResponse, status: number, page: Html): void {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page.text);
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  let text = '';
  for await (const chunk of request) {
    text += String(chunk);
    if (text.length > 10_000) throw new Refused(413, 'That is too much for one form.');
  }
  return text;
}
