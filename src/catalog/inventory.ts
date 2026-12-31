/** Turns the sets someone owns into one list of pieces. Described in docs/inventory.md. */
import type { DatabaseSync } from 'node:sqlite';
import { isFigurePart } from '../checker/inventory.ts';
import { addAmount, SetContents, type Amount, type SetInfo } from './contents.ts';
import { KINDS, kindOf, STICKERS, type Kind } from './kinds.ts';
import { catalogDate } from './open.ts';
import { ShapeFinder, type Match, type Shapes } from './shapes.ts';

export interface OwnedSet {
  /** The number on the box, "60411", or the catalog's, "60411-1". */
  readonly set: string;
  /** Boxes; 1 when left out. */
  readonly count?: number;
  /** The version of the set's inventory, for those who know which one they have. */
  readonly version?: number;
}

/** What one box holds, and how many boxes there are. */
export interface CountedSet extends SetInfo, Amount {
  readonly boxes: number;
  /** The version that was asked for. */
  readonly version?: number;
  /** All versions the catalog has. */
  readonly versions: readonly number[];
  /** Other sets sold under the same box number. */
  readonly sameNumber: readonly string[];
}

export interface Source extends Amount {
  /** Rebrickable's number and name. */
  readonly part: string;
  readonly name: string;
  readonly match: Match;
  /** Of a part of a figure: the LDraw part without its print, where the line has one with it. A build may draw either. */
  readonly plain?: string;
  /** LDraw colors of a torso's arms and hands, where the name tells them and they are not the torso's. */
  readonly arms?: number;
  readonly hands?: number;
}

/** All pieces that are drawn by one LDraw part in one color. */
export interface Line {
  readonly part: string;
  readonly name: string;
  readonly color: number;
  readonly colorName: string;
  readonly kind: Kind;
  /** Pieces that are exactly this. A build may rely on them; of the `similar` ones only on parts of figures, one by one. */
  count: number;
  /** More pieces of this shape that look a little different; `from` says how. */
  similar: number;
  unsure: number;
  spare: number;
  readonly from: readonly Source[];
}

/** Pieces that cannot be placed in a build. */
export interface Unmapped extends Amount {
  /** Rebrickable's number and name. */
  readonly part: string;
  readonly name: string;
  /** Missing when LDraw does not have the color; `colorName` is Rebrickable's then. */
  readonly color?: number;
  readonly colorName: string;
  readonly kind: Kind;
  readonly reason: 'sticker' | 'no-shape' | 'no-color';
  /** LDraw's number for it, when it has one but the library does not have the part. */
  readonly ldraw?: string;
}

export interface Inventory {
  /** The day of the catalog's data. */
  readonly catalog: string;
  readonly sets: readonly CountedSet[];
  /** Over all boxes, lines and unmapped pieces together. */
  readonly pieces: Amount;
  readonly lines: readonly Line[];
  readonly unmapped: readonly Unmapped[];
}

export function countPieces(owned: readonly OwnedSet[], db: DatabaseSync, library: Shapes): Inventory {
  const contents = new SetContents(db);
  const shapes = new ShapeFinder(db, library);
  const partInfo = db.prepare('SELECT name, part_cat_id category FROM parts WHERE part_num = ?');
  const colorInfo = db.prepare('SELECT name FROM colors WHERE id = ?');

  const colorNamed = db.prepare('SELECT id FROM colors WHERE name = ?');
  /** "..., White Arms, Yellow Hands" or "..., Black Arms and Hands" at the end of a torso's name. */
  const limbsOf = (name: string, torso: number): { arms?: number; hands?: number } => {
    const code = (color: string | undefined): number | undefined => {
      const id = color === undefined ? undefined : colorNamed.get(color)?.['id'];
      const found = id === undefined ? undefined : shapes.color(id as number);
      return found === torso ? undefined : found;
    };
    const both = /, ([^,]+) Arms and Hands$/.exec(name)?.[1];
    const arms = code(both ?? /, ([^,]+) Arms(?:,|$)/.exec(name)?.[1]);
    const hands = code(both ?? /, ([^,]+) Hands$/.exec(name)?.[1]);
    return { ...(arms !== undefined && { arms }), ...(hands !== undefined && { hands }) };
  };

  const wanted = findSets(owned, contents);
  const pieces = nothing();
  const items = new Map<string, { part: string; color: number } & Amount>();
  const sets = wanted.map(({ info, boxes, version, versions }): CountedSet => {
    const inBox = nothing();
    for (const item of contents.read(info.set, version)) {
      const key = `${item.part} ${item.color}`;
      let sum = items.get(key);
      if (!sum) items.set(key, (sum = { part: item.part, color: item.color, ...nothing() }));
      addAmount(sum, item, boxes);
      addAmount(inBox, item);
    }
    addAmount(pieces, inBox, boxes);
    const sameNumber = contents.sharing(info.set).filter((set) => set !== info.set);
    return { ...info, boxes, ...inBox, ...(version !== undefined && { version }), versions, sameNumber };
  });

  const lines = new Map<string, Line & { from: Source[] }>();
  const unmapped: Unmapped[] = [];
  for (const { part, color, ...amount } of items.values()) {
    const { name, category } = partInfo.get(part) as { name: string; category: number };
    const kind = kindOf(category);
    const shape = category === STICKERS ? undefined : shapes.part(part);
    const code = shapes.color(color);
    const colorName = code === undefined ? (colorInfo.get(color)!['name'] as string) : library.colors.get(code)!.name;
    if (!shape || code === undefined) {
      const reason = category === STICKERS ? 'sticker' : shape ? 'no-color' : 'no-shape';
      const ldraw = reason === 'no-shape' ? shapes.missingId(part) : undefined;
      const drawnColor = code === undefined ? {} : { color: code };
      unmapped.push({ part, name, ...drawnColor, colorName, kind, reason, ...amount, ...(ldraw !== undefined && { ldraw }) });
      continue;
    }
    const key = `${shape.part} ${code}`;
    let line = lines.get(key);
    if (!line) {
      const { name: drawn } = library.info(shape.part);
      line = { part: shape.part, name: drawn, color: code, colorName, kind, count: 0, similar: 0, unsure: 0, spare: 0, from: [] };
      lines.set(key, line);
    }
    line[shape.match === 'exact' ? 'count' : 'similar'] += amount.count;
    line.unsure += amount.unsure;
    line.spare += amount.spare;
    const plain = isFigurePart(line.name) ? shape.plain : undefined;
    line.from.push({
      part, name, match: shape.match, ...(plain && { plain: plain.part }), ...amount,
      ...((plain ?? shape).match === 'assembly' && limbsOf(name, code)),
    });
  }

  return {
    catalog: catalogDate(db),
    sets,
    pieces,
    lines: [...lines.values()].sort((a, b) => byKind(a, b) || compare(a.part, b.part) || a.color - b.color),
    unmapped: unmapped.sort((a, b) => byKind(a, b) || compare(a.part, b.part) || compare(a.colorName, b.colorName)),
  };
}

function findSets(owned: readonly OwnedSet[], contents: SetContents) {
  const problems: string[] = [];
  const found = [];
  for (const { set, count: boxes = 1, version } of owned) {
    if (!Number.isSafeInteger(boxes) || boxes < 1) problems.push(`Set ${set}: ${boxes} is not a number of boxes`);
    const info = contents.find(set);
    if (!info) {
      const others = contents.sharing(set);
      problems.push(`The catalog has no set ${set}${others.length > 0 ? `, but it has ${others.join(', ')}` : ''}`);
      continue;
    }
    const versions = contents.versions(info.set);
    if (version !== undefined && !versions.includes(version)) {
      problems.push(`Set ${info.set} has no version ${version}, only ${versions.join(', ')}`);
    }
    found.push({ info, boxes, version, versions });
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return found;
}

function nothing(): Amount {
  return { count: 0, unsure: 0, spare: 0 };
}

function byKind(a: { kind: Kind }, b: { kind: Kind }): number {
  return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind);
}

/** The same order on every machine: "3001" before "3001p01" before "3002". */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
