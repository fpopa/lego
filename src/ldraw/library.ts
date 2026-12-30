/** The part library: a part's shape, connections and name by its LDraw id. */
import type { PieceCatalog } from '../format/build.ts';
import { parseColors, type Color } from './colors.ts';
import { ConnectionReader, type Connection } from './connections.ts';
import { parseLDrawFile, type LDrawFile } from './file.ts';
import { buildGeometry, type PartGeometry } from './geometry.ts';
import { ownConnections, ownNote, type PartNote } from './own-connections.ts';

/** Where the library's files come from. Names are lower case with "/": "s/3001s01.dat". */
export interface LibraryFiles {
  /** Official files, looked up in parts/ and then in p/. */
  official(name: string): string | undefined;
  /** Files of the LDCad shadow library, looked up the same way. */
  shadow(name: string): string | undefined;
  /** The text of LDConfig.ldr. */
  colors(): string;
}

export interface PartInfo {
  readonly id: string;
  /** Such as "Brick  2 x  4". */
  readonly name: string;
  readonly movedTo?: string;
  readonly license?: string;
  readonly author?: string;
}

/** LDraw's arms and hands, right and left. */
const LIMBS = [['3818.dat', '3819.dat'], ['3820.dat']];

/** A torso whose arms and hands have these colors, as text. An empty one leaves them as they are. */
function recolored(torso: LDrawFile, colors: readonly string[]): LDrawFile {
  const lines = torso.lines.map((line) => {
    const color = line.kind === 'ref' ? colors[LIMBS.findIndex((files) => files.includes(line.file))] : undefined;
    return color ? { ...line, color: Number(color) } : line;
  });
  return { ...torso, lines };
}

export class Library implements PieceCatalog {
  readonly #files: LibraryFiles;
  /** Undefined: looked for, and not there. */
  readonly #parsed = new Map<string, LDrawFile | undefined>();
  readonly #geometry = new Map<string, PartGeometry>();
  readonly #connections: ConnectionReader;
  readonly colors: ReadonlyMap<number, Color>;

  constructor(files: LibraryFiles) {
    this.#files = files;
    this.colors = parseColors(files.colors());
    this.#connections = new ConnectionReader({
      load: (name) => this.#load(name),
      shadow: (name) => files.shadow(name),
      own: ownConnections,
    });
  }

  hasPart(id: string): boolean {
    return this.#find(`${id}.dat`) !== undefined;
  }

  hasColor(code: number): boolean {
    return this.colors.has(code);
  }

  movedTo(id: string): string | undefined {
    return this.#find(`${id}.dat`)?.movedTo;
  }

  /**
   * The one id to compare parts by: renamed parts and second numbers for the same shape lead to it.
   * Undefined when the library has no such part.
   */
  canonical(id: string): string | undefined {
    const file = this.#find(`${id}.dat`);
    const next = file?.movedTo ?? file?.aliasOf;
    return next === undefined ? file && id : this.canonical(next);
  }

  info(id: string): PartInfo {
    const { description, movedTo, license, author } = this.#load(`${id}.dat`);
    return {
      id,
      name: description,
      ...(movedTo !== undefined && { movedTo }),
      ...(license !== undefined && { license }),
      ...(author !== undefined && { author }),
    };
  }

  /**
   * Of a part, or of a torso with arms and hands in colors of their own: "76382@71@14" (`recolored`).
   * Throws when the library has no such part. "fine" draws round shapes with 48 sides in place of 16,
   * for pictures. The two differ slightly on curves, so facts about a part come from "normal".
   */
  geometry(id: string, detail: 'normal' | 'fine' = 'normal'): PartGeometry {
    const key = `${detail} ${id}`;
    let g = this.#geometry.get(key);
    if (!g) {
      const [part, ...limbs] = id.split('@') as [string, ...string[]];
      const find =
        detail === 'fine'
          ? (name: string) => this.#find(`48/${name}`) ?? this.#load(name)
          : (name: string) => this.#load(name);
      const load = limbs.length === 0 ? find : (name: string) => (name === `${part}.dat` ? recolored(find(name), limbs) : find(name));
      this.#geometry.set(key, (g = buildGeometry(`${part}.dat`, load)));
    }
    return g;
  }

  /**
   * Connection points in the part's frame. An empty list means nobody has described the part, not
   * that it connects to nothing.
   */
  connections(id: string): Connection[] {
    return this.#connections.read(`${id}.dat`);
  }

  /** For the few parts that do not hold a build together by themselves: what they are instead. */
  note(id: string): PartNote | undefined {
    return ownNote(id) ?? ownNote(this.canonical(id) ?? id);
  }

  #find(name: string): LDrawFile | undefined {
    if (this.#parsed.has(name)) return this.#parsed.get(name);
    const text = this.#files.official(name);
    const file = text === undefined ? undefined : parseLDrawFile(text);
    this.#parsed.set(name, file);
    return file;
  }

  #load(name: string): LDrawFile {
    const file = this.#find(name);
    if (!file) throw new Error(`The LDraw library has no file "${name}"`);
    return file;
  }
}
