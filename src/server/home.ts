/** Serves the home: your sets, on this computer only. Node only. */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import type { Plugin, ViteDevServer } from 'vite';
import { SetContents, type SetInfo } from '../catalog/contents.ts';
import { countPieces, type Inventory } from '../catalog/inventory.ts';
import type { Html } from '../home/html.ts';
import { lookUp, MySets } from '../home/my-sets.ts';
import { messagePage, setsPage, type ShownSet } from '../home/pages.ts';
import { drawable, SetPictures } from '../home/set-pictures.ts';
import type { Library } from '../ldraw/library.ts';
import { serve } from './serve.ts';

export interface HomeOptions {
  readonly library: Library;
  readonly catalog: DatabaseSync;
  readonly mySets?: MySets;
  readonly port?: number;
  readonly open?: boolean;
}

export function startHome({ library, catalog, mySets = new MySets(), port, open }: HomeOptions): Promise<ViteDevServer> {
  return serve(homePages(library, catalog, mySets), { ...(port !== undefined && { port }), ...(open !== undefined && { open }) });
}

function homePages(library: Library, catalog: DatabaseSync, mySets: MySets): Plugin {
  const contents = new SetContents(catalog);
  const pictures = new SetPictures(library);
  const boxes = new Map<string, Inventory>();
  /** What is in one box. */
  const boxOf = (set: string): Inventory => {
    let box = boxes.get(set);
    if (!box) boxes.set(set, (box = countPieces([{ set }], catalog, library)));
    return box;
  };
  const shown = (info: SetInfo, count: number): ShownSet => {
    const box = boxOf(info.set);
    const drawn = drawable(box).reduce((sum, { count: n }) => sum + n, 0);
    return { ...info, boxes: count, pieces: box.pieces.count, undrawn: box.pieces.count - drawn };
  };

  const sets = (query: URLSearchParams): Html => {
    const known: ShownSet[] = [];
    const unknown: { set: string; boxes: number }[] = [];
    for (const mine of mySets.all()) {
      const info = contents.find(mine.set);
      if (info) known.unshift(shown(info, mine.boxes));
      else unknown.push(mine);
    }
    const typed = query.get('find');
    const answer = typed === null ? undefined : lookUp(typed, contents);
    const [gone, had] = [contents.find(query.get('removed') ?? ''), Number(query.get('had'))];
    return setsPage({
      sets: known,
      unknown,
      ...(answer && { search: { typed: typed!, answer: answer.found ? { ...answer, shown: shown(answer.set, 0) } : answer } }),
      ...(gone && had > 0 && { removed: { set: gone.set, name: gone.name, boxes: had } }),
    });
  };

  const put = async (request: IncomingMessage): Promise<string> => {
    const form = new URLSearchParams(await bodyOf(request));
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

  const answer = async (request: IncomingMessage, response: ServerResponse, next: () => void): Promise<void> => {
    const url = new URL(request.url ?? '/', 'http://home');
    const picture = /^\/pictures\/sets\/([\w.-]+)\.png$/.exec(url.pathname)?.[1];
    if (request.method === 'POST' && url.pathname === '/sets') {
      // A page of another site could send this form too: browsers say where a form comes from.
      if (request.headers.origin !== `http://${request.headers.host}`) throw new Refused(403, 'This did not come from a page of this app.');
      response.writeHead(303, { Location: await put(request) }).end();
    } else if (url.pathname === '/') {
      response.writeHead(302, { Location: '/sets' }).end();
    } else if (url.pathname === '/sets') {
      reply(response, 200, sets(url.searchParams));
    } else if (picture !== undefined) {
      const info = contents.find(picture);
      if (info?.set !== picture) throw new Refused(404, `The catalog has no set ${picture}.`);
      const file = await pictures.of(drawable(boxOf(picture)));
      response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' }).end(readFileSync(file));
    } else next();
  };

  return {
    name: 'home',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        answer(request, response, next).catch((error: unknown) => {
          const { message } = error as Error;
          if (!(error instanceof Refused)) console.error(error);
          reply(response, error instanceof Refused ? error.status : 500, messagePage('That did not work', message));
        });
      });
    },
  };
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
