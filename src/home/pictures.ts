/**
 * Pictures of pieces: all of one box, laid out by color, or a single one. Made when first asked for,
 * one at a time, and kept in `pictures/` in the data folder, which can be deleted at any time. Node only.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Inventory } from '../catalog/inventory.ts';
import { dataFolder } from '../data/folder.ts';
import { openShapes } from '../data/shapes.ts';
import { takePictures } from '../headless/chrome.ts';
import type { Library } from '../ldraw/library.ts';
import { renderModel, type PartShape } from '../render/model.ts';
import { IDENTITY, ORIGIN } from '../transform.ts';
import { layOut, PICTURE, TABLE, WIDE, type Laid } from './layout.ts';
import type { Look } from './table.ts';

/** Pictures that nobody has looked at for this long are deleted. */
const KEPT = 14 * 24 * 60 * 60 * 1000;
const SOURCE = resolve(import.meta.dirname, '..');

/** What can be drawn of a set: exact pieces, and those whose shape is right. */
export function drawable({ lines }: Pick<Inventory, 'lines'>): Laid[] {
  return lines.map(({ part, color, count, similar }) => ({ part, color, count: count + similar })).filter((l) => l.count > 0);
}

/** All pieces of one box. */
export const BOX: Look = { ...PICTURE, view: { azimuth: 0, elevation: 66 }, page: TABLE, table: { aspect: 1.35 } };
/** All colored pieces in one wide picture. */
export const RAINBOW: Look = { ...WIDE, view: { azimuth: 0, elevation: 52 }, page: TABLE, table: { aspect: 2.7 } };
/** Every piece: for a wide window, and for a phone, where the back is at the top and the colors come first. */
export const TABLES: Readonly<Record<'wide' | 'tall', Look>> = {
  wide: { width: 1440, height: 590, view: { azimuth: 0, elevation: 62 }, page: TABLE, table: { aspect: 2.8, dense: true, graysBehind: true } },
  tall: { width: 780, height: 1200, view: { azimuth: 0, elevation: 72 }, page: TABLE, table: { aspect: 0.6, dense: true } },
};
/** A single piece. */
const PIECE = { width: 200, height: 160, view: { azimuth: 35, elevation: 28 } };
/** So many of them are taken in one go. Starting the browser takes longer than a picture. */
const BATCH = 40;
/** LDU. A piece as long as this fills its picture, and smaller ones look smaller, but not by as much as they are. */
const FULL = 200;
const LEAST_FILL = 0.42;

export class Pictures {
  readonly #library: Library;
  readonly #folder: string;
  readonly #version: string;
  readonly #making = new Map<string, Promise<string>>();
  #wanted: { part: string; color: number; page: string; file: string; taken: () => void; failed: (error: unknown) => void }[] = [];
  #shapes: ((part: string) => PartShape) | undefined;
  #last: Promise<unknown> = Promise.resolve();

  constructor(library: Library, folder = dataFolder()) {
    this.#library = library;
    this.#folder = join(folder, 'pictures');
    // Another download, or a change in how pictures are made, means other pictures.
    const hash = createHash('sha256').update(readFileSync(join(folder, 'manifest.json')));
    const code = ['home/layout.ts', 'home/pictures.ts', 'home/table.ts', ...['ldraw', 'render'].flatMap((d) => readdirSync(join(SOURCE, d)).sort().map((f) => `${d}/${f}`))];
    for (const file of code) hash.update(readFileSync(join(SOURCE, file)));
    this.#version = hash.digest('hex');
    mkdirSync(this.#folder, { recursive: true });
    for (const name of readdirSync(this.#folder)) {
      const file = join(this.#folder, name);
      if (Date.now() - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > KEPT) rmSync(file, { force: true });
    }
  }

  /** The file with a picture of many pieces, once it is there. */
  of(items: readonly Laid[], look: Look = BOX): Promise<string> {
    return this.#picture([items, look], look.table?.dense ? 'jpg' : 'png', (file) => this.#inTurn(() => this.#takeTable(items, look, file)));
  }

  /** The same for a single piece, on a page of some color. */
  ofPiece(part: string, color: number, page: string = TABLE): Promise<string> {
    return this.#picture([part, color, page, PIECE], 'png', (file) => {
      const { promise, resolve: taken, reject: failed } = Promise.withResolvers<void>();
      this.#wanted.push({ part, color, page, file, taken, failed });
      void this.#inTurn(() => this.#takeWanted());
      return promise;
    });
  }

  /** Starts on pictures that a page is about to ask for: a browser asks for six at a time, which would be slow. */
  prepare(pieces: readonly { readonly part: string; readonly color: number }[]): void {
    // The last ones wanted are taken first.
    for (const { part, color } of pieces.toReversed()) this.ofPiece(part, color).catch((error: unknown) => console.error(error));
  }

  shapeOf(part: string): PartShape {
    return (this.#shapes ??= openShapes(this.#library))(part);
  }

  #picture(of: unknown, type: 'png' | 'jpg', make: (file: string) => Promise<unknown>): Promise<string> {
    const name = createHash('sha256').update(this.#version).update(JSON.stringify(of)).digest('hex').slice(0, 24);
    const file = join(this.#folder, `${name}.${type}`);
    if (existsSync(file)) {
      utimesSync(file, new Date(), new Date());
      return Promise.resolve(file);
    }
    let made = this.#making.get(file);
    if (!made) {
      made = make(file).then(() => file);
      this.#making.set(file, made);
      made.catch(() => {}).finally(() => this.#making.delete(file));
    }
    return made;
  }

  /** Each round takes a browser of its own: together they would take the computer from its user. */
  #inTurn(take: () => Promise<void>): Promise<void> {
    const done = this.#last.then(take);
    this.#last = done.catch(() => {});
    return done;
  }

  async #takeTable(items: readonly Laid[], { width, height, view, page, table }: Look, file: string): Promise<void> {
    const shapeOf = (part: string): PartShape => this.shapeOf(part);
    const pieces = layOut(items, { boundsOf: (part) => shapeOf(part).bounds, valueOf: (color) => this.#library.colors.get(color)!.value, ...table! });
    // Pixels from one piece to the next: fewer of them, and the lines give way to the colors.
    const room = Math.sqrt((2 * width * 2 * height) / pieces.length);
    const [picture] = await takePictures(renderModel(pieces, this.#library, shapeOf), {
      shots: [{ view }],
      width: 2 * width,
      height: 2 * height,
      samples: 128,
      page,
      ...(table?.dense && { jpeg: 0.9, lines: Math.min(1, Math.max(0.1, (room - 12) / 50)) }),
    });
    this.#write(file, picture!);
  }

  /** One batch of what is wanted by now, the last first. Every wish has a turn of its own, so there are always enough. */
  async #takeWanted(): Promise<void> {
    const page = this.#wanted.at(-1)?.page;
    const batch = this.#wanted.filter((w) => w.page === page).slice(-BATCH).reverse();
    this.#wanted = this.#wanted.filter((w) => !batch.includes(w));
    if (batch.length === 0) return;
    try {
      const pieces = batch.map(({ part, color }, i) => ({ path: `piece-${i}`, part, color, steps: [0], ...ORIGIN, rotation: IDENTITY }));
      const shots = pieces.map(({ part }, only) => {
        const { min, max } = this.shapeOf(part).bounds;
        const longest = Math.max(...max.map((m, i) => m - min[i]!));
        return { view: PIECE.view, only, fill: Math.min(1, Math.max(LEAST_FILL, Math.sqrt(longest / FULL))) };
      });
      const { width, height } = PIECE;
      const taken = await takePictures(renderModel(pieces, this.#library, (part) => this.shapeOf(part)), { shots, width: 2 * width, height: 2 * height, samples: 48, page: page! });
      batch.forEach((w, i) => {
        this.#write(w.file, taken[i]!);
        w.taken();
      });
    } catch (error) {
      for (const w of batch) w.failed(error);
    }
  }

  /** Under another name first, so that nobody reads half a file. */
  #write(file: string, picture: Buffer): void {
    const unfinished = `${file}.${process.pid}`;
    writeFileSync(unfinished, picture);
    renameSync(unfinished, file);
  }
}
