/** Rule 5: the pieces are there. The list comes from docs/inventory.md, or from anywhere else. */
import { z } from 'zod';
import type { Yours } from '../format/build.ts';
import { list, report, type Accepted, type Finding, type RuleReport } from './report.ts';

/** So many of a part in a color. */
export interface Stock {
  readonly part: string;
  readonly color: number;
  readonly count: number;
  /** The real pieces behind it, in the catalog's words. Those that do not match exactly are not in `count`. */
  readonly from?: readonly Source[] | undefined;
}

interface Source {
  readonly part: string;
  readonly name: string;
  readonly match: string;
  /** The part without the print, where the line has one with it. */
  readonly plain?: string | undefined;
  readonly count: number;
}

const amount = z.int().nonnegative();
const source = z.object({ part: z.string(), name: z.string(), match: z.string(), plain: z.string().optional(), count: amount });
const stock = z.array(z.object({ part: z.string(), color: z.int(), count: amount, from: z.array(source).optional() }));

/** What a figure is made of. Only these may stand for a piece whose print LDraw lacks: on a person one expects it to differ. */
const FIGURE = /^Minifig (?:Torso|Hips|Head)\b/;
export const isFigurePart = (name: string): boolean => FIGURE.test(name);

/** Reads a plain list, or a file with the list under `lines`, as `npm run inventory` writes it. Other fields are ignored. */
export function parseStock(json: unknown): Stock[] {
  const rows = typeof json === 'object' && json !== null && 'lines' in json ? json.lines : json;
  const parsed = stock.safeParse(rows);
  if (parsed.success) return parsed.data;
  const [issue] = parsed.error.issues;
  throw new Error(`Not an inventory, a list of { part, color, count }: ${issue!.path.join('.')} ${issue!.message}`);
}

export interface PartNames {
  /** The one id of a part that has several. */
  canonical(id: string): string | undefined;
  colorName(code: number): string;
  /** LDraw's name of a part. */
  partName(id: string): string;
}

interface Needed {
  readonly path: string;
  readonly part: string;
  readonly color: number;
  readonly yours?: Pick<Yours, 'part'>;
}

/** A part in a color of which a build needs more than there are. */
export interface Shortage {
  /** The canonical id. */
  readonly part: string;
  readonly color: number;
  /** The catalog's number, when the build names the real piece. */
  readonly yours?: string;
  readonly there: number;
  /** Paths of all pieces that use it: more than are `there`. */
  readonly users: readonly string[];
  /** What the build leaves of the same part in other colors, the most first. */
  readonly leftOver: readonly { readonly color: number; readonly count: number }[];
}

export interface Count {
  readonly kinds: number;
  readonly shortages: readonly Shortage[];
  /** Pieces that are drawn a little differently, on purpose, and are there. */
  readonly similar: readonly { readonly part: string; readonly color: number; readonly users: readonly string[]; readonly source: Source }[];
}

/**
 * Exact pieces and named real ones are counted apart, so that none is counted twice. A named one may be drawn without its
 * print also when LDraw has the print: it often gets one later, and the piece is the same. It is no exact piece then.
 */
export function findShortages(pieces: readonly Needed[], stock: readonly Stock[], names: Pick<PartNames, 'canonical'>): Count {
  const idOf = (part: string): string => names.canonical(part) ?? part;
  const have = new Map<string, Map<number, number>>();
  const real = new Map<string, Source & { readonly line: string }>();
  const realKey = (part: string, color: number, yours: string): string => `${part} ${color} ${yours}`;
  for (const { part, color, count, from = [] } of stock) {
    const id = idOf(part);
    let colors = have.get(id);
    if (!colors) have.set(id, (colors = new Map()));
    colors.set(color, (colors.get(color) ?? 0) + count);
    for (const s of from) {
      if (s.match === 'exact' && s.plain === undefined) continue;
      const key = realKey(idOf(s.plain ?? part), color, s.part);
      real.set(key, { ...s, line: id, count: s.count + (real.get(key)?.count ?? 0) });
    }
  }
  const need = new Map<string, Map<number, string[]>>();
  const named = new Map<string, { part: string; color: number; yours: string; users: string[] }>();
  for (const { path, part, color, yours } of pieces) {
    const id = idOf(part);
    if (yours) {
      const key = realKey(id, color, yours.part);
      if (!named.has(key)) named.set(key, { part: id, color, yours: yours.part, users: [] });
      named.get(key)!.users.push(path);
      continue;
    }
    let colors = need.get(id);
    if (!colors) need.set(id, (colors = new Map()));
    colors.set(color, [...(colors.get(color) ?? []), path]);
  }

  for (const [key, { color, users }] of named) {
    const source = real.get(key);
    if (source?.match !== 'exact') continue;
    const colors = have.get(source.line)!;
    colors.set(color, colors.get(color)! - Math.min(users.length, source.count));
  }

  const shortages: Shortage[] = [];
  for (const [part, colors] of need) {
    for (const [color, users] of colors) {
      const there = have.get(part)?.get(color) ?? 0;
      if (users.length <= there) continue;
      const leftOver = [...(have.get(part) ?? [])]
        .map(([c, count]) => ({ color: c, count: count - (colors.get(c)?.length ?? 0) }))
        .filter(({ count }) => count > 0)
        .sort((p, q) => q.count - p.count);
      shortages.push({ part, color, there, users, leftOver });
    }
  }
  const similar = [];
  for (const [key, { part, color, yours, users }] of named) {
    const source = real.get(key);
    if (source && users.length <= source.count) similar.push({ part, color, users, source });
    else shortages.push({ part, color, yours, there: source?.count ?? 0, users, leftOver: [] });
  }
  return { kinds: [...need.values()].reduce((sum, colors) => sum + colors.size, 0) + named.size, shortages, similar };
}

export function checkInventory(pieces: readonly Needed[], stock: readonly Stock[], names: PartNames): RuleReport {
  const { kinds, shortages, similar } = findShortages(pieces, stock, names);
  const color = (code: number): string => `${code} (${names.colorName(code)})`;
  const findings = shortages.map(({ part, color: code, yours, there, users, leftOver }): Finding => {
    const other =
      yours !== undefined
        ? 'Only a piece that has this shape and color, and looks different, can be named as yours.'
        : leftOver.length > 0
          ? `Left over of the same part: ${leftOver.slice(0, 5).map((l) => `${l.count} in color ${color(l.color)}`).join(', ')}.`
          : 'None is left over in another color either.';
    const what = `part ${part} in color ${color(code)}${yours === undefined ? '' : `, as the real piece ${yours}`}`;
    return {
      verdict: 'fail',
      pieces: users,
      message: `${users.length - there} short of ${what}: the build uses ${users.length} (${list(users, 4)}), the inventory has ${there}. ${other}`,
    };
  });
  const missing = shortages.reduce((sum, { users, there }) => sum + users.length - there, 0);
  for (const { path, part, yours } of pieces) {
    if (!yours || isFigurePart(names.partName(part))) continue;
    findings.push({ verdict: 'fail', pieces: [path], message: `"${path}" (${part}) names a real piece that is not quite what is drawn. Only torsos, legs and heads of figures may do that.` });
  }
  const accepted = similar.map(({ part, color: code, users, source }): Accepted => ({
    pieces: users,
    message: `${list(users, 4)}: drawn as ${part} in color ${color(code)}. The real piece may look different: ${source.part}, "${source.name}". The build uses ${users.length} of ${source.count}.`,
  }));
  const plain = similar.reduce((sum, { users }) => sum + users.length, 0);
  return report('inventory', `${pieces.length} pieces of ${kinds} kinds needed, ${missing} missing${plain > 0 ? `; ${plain} may look different from the picture` : ''}`, findings, accepted);
}
