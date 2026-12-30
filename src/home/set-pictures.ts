/**
 * Pictures of sets: all pieces of one box, laid out by color. Made when first asked for, one at a
 * time, and kept in `pictures/` in the data folder, which can be deleted at any time. Node only.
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
import { layOut, PICTURE, TABLE, type Laid } from './layout.ts';

const VIEW = { azimuth: 0, elevation: 66 };
/** Pictures that nobody has looked at for this long are deleted. */
const KEPT = 14 * 24 * 60 * 60 * 1000;
const SOURCE = resolve(import.meta.dirname, '..');

/** What can be drawn of a set: exact pieces, and those whose shape is right. */
export function drawable({ lines }: Pick<Inventory, 'lines'>): Laid[] {
  return lines.map(({ part, color, count, similar }) => ({ part, color, count: count + similar })).filter((l) => l.count > 0);
}

export class SetPictures {
  readonly #library: Library;
  readonly #folder: string;
  readonly #version: string;
  readonly #making = new Map<string, Promise<string>>();
  #shapeOf: ((part: string) => PartShape) | undefined;
  #last: Promise<unknown> = Promise.resolve();

  constructor(library: Library, folder = dataFolder()) {
    this.#library = library;
    this.#folder = join(folder, 'pictures');
    // Another download, or a change in how pictures are made, means other pictures.
    const hash = createHash('sha256').update(readFileSync(join(folder, 'manifest.json')));
    const code = ['home/layout.ts', 'home/set-pictures.ts', ...['ldraw', 'render'].flatMap((d) => readdirSync(join(SOURCE, d)).sort().map((f) => `${d}/${f}`))];
    for (const file of code) hash.update(readFileSync(join(SOURCE, file)));
    this.#version = hash.digest('hex');
    mkdirSync(this.#folder, { recursive: true });
    for (const name of readdirSync(this.#folder)) {
      const file = join(this.#folder, name);
      if (Date.now() - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > KEPT) rmSync(file, { force: true });
    }
  }

  /** The file with the picture, once it is there. */
  of(items: readonly Laid[]): Promise<string> {
    const name = createHash('sha256').update(this.#version).update(JSON.stringify(items)).digest('hex').slice(0, 24);
    const file = join(this.#folder, `${name}.png`);
    if (existsSync(file)) {
      utimesSync(file, new Date(), new Date());
      return Promise.resolve(file);
    }
    let made = this.#making.get(file);
    if (!made) {
      // Each one takes a browser of its own: together they would take the computer from its user.
      made = this.#last.then(() => this.#make(items, file));
      this.#last = made.catch(() => {});
      this.#making.set(file, made);
      void this.#last.then(() => this.#making.delete(file));
    }
    return made;
  }

  async #make(items: readonly Laid[], file: string): Promise<string> {
    const shapeOf = (this.#shapeOf ??= openShapes(this.#library));
    const { width, height } = PICTURE;
    const pieces = layOut(items, {
      boundsOf: (part) => shapeOf(part).bounds,
      valueOf: (color) => this.#library.colors.get(color)!.value,
      aspect: 1.35,
    });
    const [picture] = await takePictures(renderModel(pieces, this.#library, shapeOf), { shots: [{ view: VIEW }], width: 2 * width, height: 2 * height, samples: 128, page: TABLE });
    const unfinished = `${file}.${process.pid}`;
    writeFileSync(unfinished, picture!);
    renameSync(unfinished, file);
    return file;
  }
}
