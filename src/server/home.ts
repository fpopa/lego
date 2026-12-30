/** Serves the home: your sets, and the builds that they suffice for, on this computer only. Node only. */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Plugin, ViteDevServer } from 'vite';
import { bookletPages } from '../app/booklet.ts';
import { DATA_PATH, WAYS_PATH } from '../app/data.ts';
import { colorName, partName } from '../app/labels.ts';
import type { SetInfo } from '../catalog/contents.ts';
import type { Line, Unmapped } from '../catalog/inventory.ts';
import { KINDS } from '../catalog/kinds.ts';
import { picturesOf } from '../home/about.ts';
import { buildPage, buildsPage, dismissedPage, type BuildOnPage, type ColorShare, type Owned, type SupplyOnPage } from '../home/builds-page.ts';
import { Dismissed } from '../home/dismissed.ts';
import type { Html } from '../home/html.ts';
import { isColored, rankOf, type Laid } from '../home/layout.ts';
import { isInUse, lookUp, MOST_BOXES, MySets, type MySet } from '../home/my-sets.ts';
import { drawable, Pictures, RAINBOW, TABLES } from '../home/pictures.ts';
import { piecesPage, type ColorTile, type Found, type PieceTile, type TableOnPage } from '../home/pieces-page.ts';
import { amountOf, select, totals, type Wanted } from '../home/pieces.ts';
import { Places } from '../home/places.ts';
import { setsPage, type Changed, type ShownSet } from '../home/sets-page.ts';
import { messagePage } from '../home/shell.ts';
import { readShelf, SHELF, type Shelf, type ShownBuild } from '../home/shelf.ts';
import { Stock } from '../home/stock.ts';
import { fitsOnTable, placesOn } from '../home/table.ts';
import type { Library } from '../ldraw/library.ts';
import { BuildAnswers } from './app.ts';
import { serve, type ServeOptions } from './serve.ts';

export interface HomeOptions extends ServeOptions {
  readonly library: Library;
  readonly catalog: DatabaseSync;
  readonly mySets?: MySets;
  readonly places?: Places;
  readonly dismissed?: Dismissed;
  /** The folder with the builds. */
  readonly shelf?: string;
  readonly pictures?: Pictures;
}

export function startHome({ library, catalog, mySets = new MySets(), places = new Places(), dismissed = new Dismissed(), shelf = SHELF, pictures = new Pictures(library), ...options }: HomeOptions): Promise<ViteDevServer> {
  return serve(homePages(library, new Stock(library, catalog), mySets, places, dismissed, resolve(shelf), pictures), options);
}

function homePages(library: Library, stock: Stock, mySets: MySets, places: Places, dismissed: Dismissed, folder: string, pictures: Pictures): Plugin {
  const { contents } = stock;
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

  const ownedOf = (sets: readonly MySet[]): Owned => {
    const used = sets.filter(isInUse).length;
    return { sets: used, off: sets.length - used, pieces: stock.all(sets).pieces.count };
  };
  const supplyOf = ({ pieces, report }: ShownBuild, sets: readonly MySet[]): SupplyOnPage | undefined => {
    const supply = stock.supply(pieces, sets, report.sets);
    if (!supply) return undefined;
    const named = ({ set, boxes }: MySet) => ({ id: set, set: set.replace(/-1$/, ''), name: contents.find(set)!.name, boxes });
    return { off: supply.off.map(named), more: supply.more.map((s) => ({ ...named(s), another: sets.some((m) => m.set === s.set) })), nowhere: supply.nowhere };
  };
  const nameOf = (code: number): string => colorName(library.colors.get(code)!.name);
  const onPage = (shown: ShownBuild, sets: readonly MySet[]): BuildOnPage => {
    const { name, build, pieces, about } = shown;
    const counts = new Map<number, number>();
    for (const { color } of pieces) counts.set(color, (counts.get(color) ?? 0) + 1);
    const colors = [...counts].map(([code, count]): ColorShare => ({ value: library.colors.get(code)!.value, name: nameOf(code), count }));
    const missing = stock.shortages(pieces, sets).map(({ part, color, there, users, leftOver }) => ({
      part,
      color,
      name: partName(library.info(part).name),
      colorName: nameOf(color),
      needed: users.length,
      there,
      instead: leftOver.filter((l) => l.count >= users.length - there).map((l) => nameOf(l.color)),
    }));
    const steps = bookletPages(build).length;
    const step = places.of(name, steps);
    return { name, title: build.title, about, pieces: pieces.length, colors: colors.sort((a, b) => rankOf(a.value) - rankOf(b.value)), missing, supply: supplyOf(shown, sets), steps, ...(step !== undefined && { step }) };
  };

  const setShown = (info: SetInfo, boxes: number, use = true): ShownSet => {
    const box = stock.box(info.set);
    const drawn = drawable(box).reduce((sum, { count }) => sum + count, 0);
    return { ...info, boxes, use, pieces: box.pieces.count, undrawn: box.pieces.count - drawn };
  };

  /** What a change of one set did: compares the list with what it was when `was` boxes of the set counted. */
  const changeOf = (set: string, was: number): Changed | undefined => {
    const info = contents.find(set);
    if (info?.set !== set || !Number.isInteger(was) || was < 0 || was > MOST_BOXES) return undefined;
    const mine = mySets.all();
    const now = mine.find((s) => s.set === set);
    const count = now && isInUse(now) ? now.boxes : 0;
    // Sent twice: nothing changed the second time.
    if (count === was && count > 0) return undefined;
    const others = mine.filter((s) => s !== now);
    const away = new Set(dismissed.all());
    const builds = shelf().shown.filter((b) => !away.has(b.name));
    // Everything of before first: the pieces are counted once for each list.
    const ready = (list: readonly MySet[]): Set<ShownBuild> => new Set(builds.filter((b) => stock.shortages(b.pieces, list).length === 0));
    const before = ready(was > 0 ? [...others, { set, boxes: was }] : others);
    const after = ready(mine);
    const named = (some: readonly ShownBuild[]) => some.map((b) => ({ name: b.name, title: b.build.title }));
    return {
      name: info.name,
      pieces: (count - was) * stock.box(set).pieces.count,
      can: named(builds.filter((b) => after.has(b) && !before.has(b))),
      cannot: named(builds.filter((b) => before.has(b) && !after.has(b))),
    };
  };

  const sets = (query: URLSearchParams): Html => {
    const known: ShownSet[] = [];
    const unknown: { set: string; boxes: number }[] = [];
    for (const mine of mySets.all()) {
      const info = contents.find(mine.set);
      if (info) known.unshift(setShown(info, mine.boxes, isInUse(mine)));
      else unknown.push(mine);
    }
    const typed = query.get('find');
    const answer = typed === null ? undefined : lookUp(typed, contents);
    const [gone, had] = [contents.find(query.get('removed') ?? ''), Number(query.get('had'))];
    const changed = query.has('was') ? changeOf(query.get('changed') ?? '', Number(query.get('was'))) : undefined;
    return setsPage({
      sets: known,
      unknown,
      ...(answer && { search: { typed: typed!, answer: answer.found ? { ...answer, shown: setShown(answer.set, 0) } : answer } }),
      ...(gone && had > 0 && { removed: { set: gone.set, name: gone.name, boxes: had, use: query.get('use') !== 'no' } }),
      ...(changed && { changed }),
    });
  };

  /** What the picture of all pieces shows. */
  const onTable = (mine: readonly MySet[]): Laid[] => drawable(stock.all(mine)).filter(({ part }) => fitsOnTable(pictures.shapeOf(part)));

  let laid: { of: string; tables: TableOnPage[] } | undefined;
  const tablesOf = (mine: readonly MySet[]): TableOnPage[] => {
    const of = JSON.stringify(mine);
    if (laid?.of !== of) {
      const items = onTable(mine);
      const tables = (['wide', 'tall'] as const).map((name): TableOnPage => {
        const { width, height } = TABLES[name];
        return { name, width, height, places: placesOn(items, TABLES[name], library, (part) => pictures.shapeOf(part)) };
      });
      laid = { of, tables: items.length > 0 ? tables : [] };
    }
    return laid.tables;
  };

  const pieces = (query: URLSearchParams): Html => {
    const listed = mySets.all();
    const mine = listed.filter(isInUse);
    const inventory = stock.all(mine);
    const all = select(inventory, {});
    const tile = (l: Line): PieceTile => ({ part: l.part, color: l.color, name: partName(l.name), colorName: colorName(l.colorName), count: amountOf(l) });
    const undrawn = (list: readonly Unmapped[]) => list.map((u) => ({ name: u.name, colorName: colorName(u.colorName), count: u.count }));
    const colorTile = (code: number, count: number): ColorTile => {
      const { name, value, opacity } = library.colors.get(code)!;
      return { code, name: colorName(name), value, clear: opacity < 1, count };
    };
    const kindsOf = (lines: readonly Line[]) => {
      const counts = totals(lines, (l) => l.kind);
      return KINDS.flatMap((kind) => (counts.has(kind) ? [{ kind, count: counts.get(kind)! }] : []));
    };

    // An empty search is no search.
    const [code, kind, part, words] = [query.get('color') || undefined, query.get('kind') || undefined, query.get('part') || undefined, query.get('q')?.trim() || undefined];
    const color = code === undefined ? undefined : Number(code);
    if (color !== undefined && !library.hasColor(color)) throw new Refused(404, `There is no color ${code}.`);
    const known = KINDS.find((k) => k === kind);
    if (kind !== undefined && !known) throw new Refused(404, `There is no kind "${kind}".`);
    const wanted: Wanted = { ...(color !== undefined && { color }), ...(known && { kind: known }), ...(part !== undefined && { part }), ...(words !== undefined && { words }) };
    let found: Found | undefined;
    if (Object.keys(wanted).length > 0) {
      const own = select(inventory, wanted);
      const [line] = part !== undefined && color !== undefined ? own.lines : [];
      if (part !== undefined && !line) throw new Refused(404, `There is no piece ${part} in that color in your sets.`);
      const from = mine.flatMap(({ set, boxes }) => {
        const there = line && contents.find(set)?.set === set ? stock.box(set).lines.find((l) => l.part === line.part && l.color === line.color) : undefined;
        return there && amountOf(there) > 0 ? [{ set, name: contents.find(set)!.name, count: boxes * amountOf(there) }] : [];
      });
      const others = line ? select(inventory, { part: line.part }).lines.filter((l) => l.color !== line.color) : [];
      found = {
        count: own.count,
        tiles: own.lines.map(tile),
        undrawn: undrawn(own.undrawn),
        kinds: kindsOf(select(inventory, { ...(color !== undefined && { color }), ...(words !== undefined && { words }) }).lines),
        ...(color !== undefined && { color: colorTile(color, own.count) }),
        ...(known && { kind: known }),
        ...(words !== undefined && { words }),
        ...(line && { piece: { ...tile(line), from: from.sort((a, b) => b.count - a.count), similar: line.similar, others: others.map(tile) } }),
      };
    }
    const large = all.lines.filter((l) => !fitsOnTable(pictures.shapeOf(l.part))).map(tile);
    pictures.prepare(found ? [...(found.piece ? [found.piece, ...found.piece.others] : found.tiles)] : large);
    return piecesPage({
      pieces: inventory.pieces.count,
      off: listed.length - mine.length,
      colors: [...totals(all.lines, (l) => l.color)].map(([c, n]) => colorTile(c, n)).sort((a, b) => rankOf(a.value) - rankOf(b.value)),
      kinds: kindsOf(all.lines),
      tables: tablesOf(mine),
      large,
      undrawn: undrawn(all.undrawn),
      ...(found && { found }),
    });
  };

  const putSet = (form: URLSearchParams): string => {
    const [set, had, use] = [form.get('set') ?? '', Number(form.get('had')), form.get('use')];
    if (use !== null && use !== 'yes' && use !== 'no') throw new Refused(400, 'The pieces of a set are used, or they are not.');
    const old = mySets.all().find((s) => s.set === set);
    // Without a number of boxes it is the switch.
    const count = form.has('boxes') || use === null ? Number(form.get('boxes') || NaN) : undefined;
    // Whatever is on the list already can be taken off it, also when the catalog lost it.
    if (count !== undefined && count > 0 && contents.find(set)?.set !== set) throw new Refused(400, `The catalog has no set ${set}.`);
    try {
      if (count === undefined) mySets.switch(set, use === 'yes');
      else mySets.put(set, count, use === null ? undefined : use === 'yes');
    } catch (error) {
      throw error instanceof RangeError ? new Refused(400, `${error.message}.`) : error;
    }
    const id = encodeURIComponent(set);
    const change = `changed=${id}&was=${old && isInUse(old) ? old.boxes : 0}`;
    if (count !== 0) return `/sets?${change}#set-${id}`;
    return `/sets?${change}&removed=${id}&had=${had}${old && !isInUse(old) ? '&use=no' : ''}`;
  };

  const builds = (query: URLSearchParams): Html => {
    const [mine, away, { shown }] = [mySets.all(), new Set(dismissed.all()), shelf()];
    const gone = shown.filter((b) => away.has(b.name));
    const last = gone.find((b) => b.name === query.get('dismissed'));
    const rest = shown.filter((b) => !away.has(b.name)).map((b) => onPage(b, mine));
    return buildsPage(rest, ownedOf(mine), { count: gone.length, ...(last && { last: { name: last.name, title: last.build.title } }) });
  };

  const dismissedBuilds = (): Html => {
    const { shown } = shelf();
    return dismissedPage(dismissed.all().flatMap((name) => shown.filter((b) => b.name === name).map(({ build, about }) => ({ name, title: build.title, about }))));
  };

  const putBuild = (form: URLSearchParams): string => {
    const { name } = buildNamed(form.get('build') ?? '');
    const away = form.get('dismissed');
    if (away !== 'yes' && away !== 'no') throw new Refused(400, 'A build is dismissed, or it is not.');
    dismissed.put(name, away === 'yes');
    return away === 'yes' ? `/?dismissed=${name}` : `/#${name}`;
  };

  /** The address of a picture, or of a file with it. */
  const pictureAt = async (path: string, query: URLSearchParams): Promise<string | undefined> => {
    if (path === '/pictures/colors.png') {
      const items = onTable(mySets.all()).filter((l) => isColored(library.colors.get(l.color)!.value));
      if (items.length === 0) throw new Refused(404, 'There are no colored pieces in your sets.');
      return pictures.of(items, RAINBOW);
    }
    const size = /^\/pictures\/table-(wide|tall)\.jpg$/.exec(path)?.[1] as keyof typeof TABLES | undefined;
    if (size !== undefined) return pictures.of(onTable(mySets.all()), TABLES[size]);
    const set = /^\/pictures\/sets\/([\w.-]+)\.png$/.exec(path)?.[1];
    if (set !== undefined) {
      if (contents.find(set)?.set !== set) throw new Refused(404, `The catalog has no set ${set}.`);
      return pictures.of(drawable(stock.box(set)));
    }
    const [, part, color] = /^\/pictures\/pieces\/([a-z0-9_-]+)\/(\d+)\.png$/.exec(path) ?? [];
    if (part === undefined) return undefined;
    if (!library.hasPart(part) || !library.hasColor(Number(color))) throw new Refused(404, `There is no piece ${part} in color ${color}.`);
    const build = query.get('for');
    return pictures.ofPiece(part, Number(color), build === null ? undefined : buildNamed(build).about.page);
  };

  const answer = async (server: ViteDevServer, request: IncomingMessage, response: ServerResponse, next: () => void): Promise<void> => {
    const { pathname: path, searchParams: query } = new URL(request.url ?? '/', 'http://home');
    const [, name, rest] = /^\/builds\/([^/]+)(?:\/(.*))?$/.exec(path) ?? [];
    if (request.method === 'POST') {
      // A page of another site could send this too: browsers say where it comes from.
      if (request.headers.origin !== `http://${request.headers.host}`) throw new Refused(403, 'This did not come from a page of this app.');
      const form = new URLSearchParams(await bodyOf(request));
      if (path === '/sets') return void response.writeHead(303, { Location: putSet(form) }).end();
      if (path === '/dismissed') return void response.writeHead(303, { Location: putBuild(form) }).end();
      if (name === undefined || rest !== 'place') throw new Refused(404, `There is nothing at ${path}.`);
      const steps = bookletPages(buildNamed(name).build).length;
      const step = Number(form.get('step'));
      if (Number(form.get('of')) !== steps || !Number.isInteger(step) || step < 1 || step > steps) throw new Refused(400, 'There is no such step.');
      places.put(name, { step, of: steps });
      return void response.writeHead(204).end();
    }
    if (path === '/') return reply(response, 200, builds(query));
    if (path === '/dismissed') return reply(response, 200, dismissedBuilds());
    if (path === '/sets') return reply(response, 200, sets(query));
    if (path === '/pieces') return reply(response, 200, pieces(query));
    if (name !== undefined) {
      const found = buildNamed(name);
      const mine = mySets.all();
      if (rest === undefined || rest === '') {
        const boxes = stock.boxesFor(found.pieces, mine).map((b) => ({ ...b, set: b.set.replace(/-1$/, ''), name: contents.find(b.set)!.name }));
        return reply(response, 200, buildPage({ ...onPage(found, mine), boxes, dismissed: dismissed.all().includes(name), checked: found.report.checked }, ownedOf(mine)));
      }
      if (rest === 'steps') {
        const file = readFileSync(join(server.config.root, 'index.html'), 'utf8');
        const step = places.of(name, bookletPages(found.build).length);
        const page = await server.transformIndexHtml(path, file.replace('<body ', `<body data-where="home" ${step === undefined ? '' : `data-place="${step}" `}`));
        return void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page);
      }
      if (rest === DATA_PATH || rest === WAYS_PATH) return answers.send(response, rest, found.build);
      if (picturesOf(found.about).some(({ file }) => file === rest)) return sendPicture(response, join(folder, name, rest), 'image/jpeg');
      throw new Refused(404, `There is nothing at ${path}.`);
    }
    const picture = await pictureAt(path, query);
    if (picture === undefined) next();
    else sendPicture(response, picture, picture.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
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
