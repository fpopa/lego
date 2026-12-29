/** Reads the text of one LDraw file into lines we can use. Format: https://www.ldraw.org/article/218.html */
import type { Mat3, Transform, Vec3 } from '../transform.ts';

export interface SubfileRef extends Transform {
  readonly kind: 'ref';
  readonly color: number;
  readonly file: string;
  /** Preceded by "BFC INVERTNEXT": the shape is used inside out, as for the inside of a tube. */
  readonly invert: boolean;
}

export interface Shape {
  /** 2: edge line, 3: triangle, 4: quad, 5: conditional edge line (two ends, then two control points). */
  readonly kind: 2 | 3 | 4 | 5;
  readonly color: number;
  readonly points: readonly Vec3[];
}

export interface LDrawFile {
  /** The first line: the part's name, such as "Brick  2 x  4". */
  readonly description: string;
  readonly category?: string;
  readonly license?: string;
  readonly author?: string;
  /** Set when LDraw renamed the part: the file only points to the new id. */
  readonly movedTo?: string;
  /** Set when the file is another number for exactly the same shape: LDraw's 3556 is its 3001. */
  readonly aliasOf?: string;
  /** Faces are declared to have a known front side. */
  readonly certified: boolean;
  /** Triangles and quads are already turned to counter-clockwise seen from the front. */
  readonly lines: readonly (SubfileRef | Shape)[];
}

/** Position and rotation of a file that is used just as it is. */
const UNMOVED = '0,0,0,1,0,0,0,1,0,0,0,1';

const POINTS = { 2: 2, 3: 3, 4: 4, 5: 4 } as const;

/** "S\3001S01.DAT" and "s/3001s01.dat" are the same file. */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replaceAll('\\', '/');
}

export function parseLDrawFile(text: string): LDrawFile {
  const lines: (SubfileRef | Shape)[] = [];
  let description: string | undefined;
  let category: string | undefined;
  let license: string | undefined;
  let author: string | undefined;
  let certified = false;
  let clockwise = false;
  let invert = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    const words = line.split(/\s+/);
    const type = words[0];

    if (type === '0') {
      const rest = line.slice(1).trim();
      description ??= rest;
      if (words[1] === 'BFC') {
        const flags = words.slice(2);
        if (flags.includes('NOCERTIFY')) certified = false;
        else if (flags.includes('CERTIFY')) certified = true;
        if (flags.includes('CW')) clockwise = true;
        if (flags.includes('CCW')) clockwise = false;
        if (flags.includes('INVERTNEXT')) invert = true;
      } else if (words[1] === '!CATEGORY') category = words.slice(2).join(' ');
      else if (words[1] === 'Author:') author = words.slice(2).join(' ');
      else if (words[1] === '!LICENSE') license = words.slice(2).join(' ');
      // Other "0" lines are comments to us. That includes "0 !:" (textured faces): files that have
      // them also carry plain faces for programs without textures, and those are the ones we use.
      continue;
    }

    const color = Number(words[1]);
    if (type === '1') {
      const v = numbers(words, 2, 12, line);
      lines.push({
        kind: 'ref',
        color,
        position: v.slice(0, 3) as unknown as Vec3,
        rotation: v.slice(3) as unknown as Mat3,
        file: normalizeName(words.slice(14).join(' ')),
        invert,
      });
    } else if (type === '2' || type === '3' || type === '4' || type === '5') {
      const kind = Number(type) as 2 | 3 | 4 | 5;
      const v = numbers(words, 2, POINTS[kind] * 3, line);
      const points: Vec3[] = [];
      for (let i = 0; i < v.length; i += 3) points.push([v[i]!, v[i + 1]!, v[i + 2]!]);
      if (clockwise && (kind === 3 || kind === 4)) points.reverse();
      lines.push({ kind, color, points });
    } else {
      throw new Error(`Not an LDraw line: ${line}`);
    }
    invert = false;
  }

  const moved = /^~Moved to (\S+)/i.exec(description ?? '')?.[1];
  const only = lines.length === 1 ? lines[0] : undefined;
  const alias =
    description?.startsWith('=') && only?.kind === 'ref' && [...only.position, ...only.rotation].join() === UNMOVED
      ? only.file.replace(/\.dat$/, '')
      : undefined;
  return {
    description: description ?? '',
    certified,
    lines,
    ...(category !== undefined && { category }),
    ...(license !== undefined && { license }),
    ...(author !== undefined && { author }),
    ...(moved !== undefined && { movedTo: normalizeName(moved).replace(/\.dat$/, '') }),
    ...(alias !== undefined && { aliasOf: alias }),
  };
}

function numbers(words: readonly string[], from: number, count: number, line: string): number[] {
  const out = words.slice(from, from + count).map(Number);
  if (out.length < count || out.some(Number.isNaN)) throw new Error(`Bad numbers in LDraw line: ${line}`);
  return out;
}
