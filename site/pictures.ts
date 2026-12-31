/** Every picture on the site, drawn from the same parts as the app. Node only. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dataFolder } from '../src/data/folder.ts';
import type { PlacedPart } from '../src/format/flatten.ts';
import { takePictures } from '../src/headless/chrome.ts';
import { toWebp } from '../src/headless/webp.ts';
import { layOut, TABLE, type Laid } from '../src/home/layout.ts';
import { drawable, Pictures, TABLES } from '../src/home/pictures.ts';
import type { ShownBuild } from '../src/home/shelf.ts';
import type { Stock } from '../src/home/stock.ts';
import type { MySet } from '../src/home/my-sets.ts';
import { fitsOnTable } from '../src/home/table.ts';
import type { Library } from '../src/ldraw/library.ts';
import { renderModel, type PartShape, type RenderModel } from '../src/render/model.ts';
import type { PictureRequest, Shot } from '../src/render/page.ts';
import type { Area } from '../src/render/studio.ts';
import type { View } from '../src/render/views.ts';
import { applyTransform, type Vec3 } from '../src/transform.ts';
import { asHeld, taken } from './stock.ts';

/** The code that draws. What it is asked to draw is in the name of each picture, so nothing else here matters. */
const CODE = ['headless/webp.ts', 'headless/chrome.ts', 'render', 'ldraw'];
const SOURCE = resolve(import.meta.dirname, '../src');

/** Pixels, the widest last. */
export const WIDTHS = { opening: [1200, 1800, 2600], openingTall: [780, 1170], photo: [640, 1100, 2000], set: [240, 400, 640, 1280], pile: [780, 1440, 2400], pileTall: [780, 1100], small: [360, 720], piece: [320] } as const;
/** Of the pictures that show a build. */
const FINE = 0.78;
/** Of those with very many small pieces, where nobody looks at a single one. */
const COARSE = 0.64;
/** Of the pictures as they are taken. */
export const SIZES = { opening: [2600, 1500], openingTall: [1170, 1060], share: [1200, 630], photo: [2000, 1500], small: [720, 600] } as const;

/** Single pieces that are made smaller in one go. */
const TOGETHER = 200;

interface Reach {
  readonly min: Vec3;
  readonly max: Vec3;
}

export class SitePictures {
  readonly #library: Library;
  readonly #stock: Stock;
  readonly #sets: readonly MySet[];
  readonly #home: Pictures;
  readonly #folder = join(dataFolder(), 'site-pictures');
  readonly #version: string;

  constructor(library: Library, stock: Stock, sets: readonly MySet[]) {
    this.#library = library;
    this.#stock = stock;
    this.#sets = sets;
    this.#home = new Pictures(library);
    const hash = createHash('sha256').update(readFileSync(join(dataFolder(), 'manifest.json')));
    for (const path of CODE.map((c) => join(SOURCE, c))) {
      for (const file of path.endsWith('.ts') ? [path] : readdirSync(path).sort().map((f) => join(path, f))) hash.update(readFileSync(file));
    }
    this.#version = hash.digest('hex');
    mkdirSync(this.#folder, { recursive: true });
  }

  shapeOf(part: string): PartShape {
    return this.#home.shapeOf(part);
  }

  /** What is in the picture of the pile. */
  pile(): Laid[] {
    return drawable(this.#stock.all(this.#sets)).filter(({ part }) => fitsOnTable(this.shapeOf(part)));
  }

  /** A build, and behind it every piece that it leaves over, or nothing. */
  async opening(build: ShownBuild, tall: boolean, pile = true): Promise<Buffer[]> {
    const { pieces, request } = tall
      ? this.#scene(build, { size: SIZES.openingTall, area: { x: 60, y: 250, width: 1050, height: 790 }, view: { azimuth: 14, elevation: 26 }, aspect: 1.3, shift: 0, pile })
      : this.#scene(build, { size: SIZES.opening, area: { x: 1210, y: 150, width: 1260, height: 1090 }, view: { azimuth: 16, elevation: 24 }, aspect: 2.5, shift: 420, pile });
    const [all] = await this.#drawn(pieces, request, tall ? WIDTHS.openingTall : WIDTHS.opening);
    return all!;
  }

  /** The same as a JPEG, for where the address is shared: not everything that shows it reads WebP. */
  async share(build: ShownBuild, pile = true): Promise<Buffer> {
    const { pieces, request } = this.#scene(build, { size: SIZES.share, area: { x: 270, y: 130, width: 660, height: 480 }, view: { azimuth: 16, elevation: 24 }, aspect: 2.5, shift: 0, pile });
    const [[picture]] = (await this.#kept(['share', pieces, request], 1, 1, async () => [await takePictures(this.#model(pieces), { ...request, jpeg: 0.86 })])) as [[Buffer]];
    return picture;
  }

  /** `shift` moves the pieces behind it to the left, for a build that stands on the right. LDU. */
  #scene({ pieces, about }: ShownBuild, { size: [width, height], area, view, aspect, shift, pile: withPile }: { size: readonly [number, number]; area: Area; view: View; aspect: number; shift: number; pile: boolean }): { pieces: PlacedPart[]; request: PictureRequest } {
    const request = { shots: [{ view }], width, height, area, framed: pieces.length, page: about.page, samples: 200, lines: 0.6 };
    if (!withPile) return { pieces: [...pieces], request };
    const pile = this.pile();
    const counts = taken(pile, asHeld(pieces, this.#stock.all(this.#sets).lines, this.#library), this.#library);
    const left = pile.map((l, i) => ({ ...l, count: l.count - counts[i]! })).filter((l) => l.count > 0);
    const rows = layOut(left, { boundsOf: (part) => this.shapeOf(part).bounds, valueOf: (color) => this.#library.colors.get(color)!.value, aspect, dense: true, graysBehind: true });
    const [build, table] = [this.#reach(pieces), this.#reach(rows)];
    // The front is at -z, and the floor below at +y.
    const middle = ({ min, max }: Reach): number => (min[0] + max[0]) / 2;
    const by: Vec3 = [middle(build) - middle(table) - shift, build.max[1] - table.max[1], build.max[2] + 50 - table.min[2]];
    const behind = rows.map((p): PlacedPart => ({ ...p, path: `left/${p.path}`, position: [p.position[0] + by[0], p.position[1] + by[1], p.position[2] + by[2]] }));
    return { pieces: [...pieces, ...behind], request };
  }

  pileOf(tall: boolean): Promise<Buffer[]> {
    return this.#shrunk(this.#home.of(this.pile(), TABLES[tall ? 'tall' : 'wide']), tall ? WIDTHS.pileTall : WIDTHS.pile, COARSE);
  }

  set(set: string): Promise<Buffer[]> {
    return this.#shrunk(this.#home.of(drawable(this.#stock.box(set))), WIDTHS.set, COARSE);
  }

  /** Of each kind one picture, in the same order. */
  async pieces(kinds: readonly Pick<Laid, 'part' | 'color'>[]): Promise<Buffer[]> {
    const pictures = (await Promise.all(kinds.map(({ part, color }) => this.#home.ofPiece(part, color)))).map((file) => readFileSync(file));
    const small: Buffer[] = [];
    // Many at a time: starting the browser takes longer than a picture.
    for (let i = 0; i < pictures.length; i += TOGETHER) {
      const some = pictures.slice(i, i + TOGETHER);
      const digests = some.map((picture) => createHash('sha256').update(picture).digest('hex'));
      small.push(...(await this.#kept([digests, WIDTHS.piece, FINE], some.length, 1, () => toWebp(some.map((picture) => ({ picture, widths: WIDTHS.piece, quality: FINE }))))).flat());
    }
    return small;
  }

  /** One that is in the build's folder. */
  photo(file: string): Promise<Buffer[]> {
    return this.#shrunk(file, WIDTHS.photo, FINE);
  }

  /** The build with so many of its pieces, from its main side. */
  growth({ pieces, about }: ShownBuild, counts: readonly number[]): Promise<Buffer[][]> {
    const view = { azimuth: about.side.angle, elevation: about.side.height };
    return this.small(pieces, counts.map((first) => ({ view, first })), about.page);
  }

  small(pieces: readonly PlacedPart[], shots: readonly Shot[], page: string = TABLE): Promise<Buffer[][]> {
    const [width, height] = SIZES.small;
    return this.#drawn(pieces, { shots, width, height, page, samples: 96 }, WIDTHS.small);
  }

  #reach(pieces: readonly PlacedPart[]): Reach {
    const corners = pieces.flatMap((p) => {
      const { min, max } = this.shapeOf(p.part).bounds;
      return [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z) => applyTransform(p, [x, y, z]))));
    });
    const of = (pick: (a: number, b: number) => number): Vec3 => corners.reduce((a, b) => [pick(a[0], b[0]), pick(a[1], b[1]), pick(a[2], b[2])]);
    return { min: of(Math.min), max: of(Math.max) };
  }

  #model(pieces: readonly PlacedPart[]): RenderModel {
    return renderModel(pieces, this.#library, (part) => this.shapeOf(part));
  }

  /** For every shot one file of each width. */
  async #drawn(pieces: readonly PlacedPart[], request: PictureRequest, widths: readonly number[]): Promise<Buffer[][]> {
    const make = async (): Promise<Buffer[][]> => toWebp((await takePictures(this.#model(pieces), request)).map((picture) => ({ picture, widths, quality: FINE })));
    return this.#kept([pieces, request, widths, FINE], request.shots.length, widths.length, make);
  }

  async #shrunk(file: string | Promise<string>, widths: readonly number[], quality: number): Promise<Buffer[]> {
    const picture = readFileSync(await file);
    const [all] = await this.#kept([createHash('sha256').update(picture).digest('hex'), widths, quality], 1, widths.length, () => toWebp([{ picture, widths, quality }]));
    return all!;
  }

  async #kept(of: unknown, shots: number, widths: number, make: () => Promise<Buffer[][]>): Promise<Buffer[][]> {
    const name = createHash('sha256').update(this.#version).update(JSON.stringify(of)).digest('hex').slice(0, 24);
    const files = Array.from({ length: shots }, (_, shot) => Array.from({ length: widths }, (_, w) => join(this.#folder, `${name}-${shot}-${w}.webp`)));
    if (files.flat().every((file) => existsSync(file))) return files.map((row) => row.map((file) => readFileSync(file)));
    const made = await make();
    made.forEach((row, shot) => row.forEach((picture, w) => writeFileSync(files[shot]![w]!, picture)));
    return made;
  }
}
