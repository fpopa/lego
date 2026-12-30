/** Rule 5: the pieces are there. The list comes from docs/inventory.md, or from anywhere else. */
import { z } from 'zod';
import { list, report, type Finding, type RuleReport } from './report.ts';

/** So many of a part in a color. */
export interface Stock {
  readonly part: string;
  readonly color: number;
  readonly count: number;
}

const stock = z.array(z.object({ part: z.string(), color: z.int(), count: z.int().nonnegative() }));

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
}

interface Needed {
  readonly path: string;
  readonly part: string;
  readonly color: number;
}

/** A part in a color of which a build needs more than there are. */
export interface Shortage {
  /** The canonical id. */
  readonly part: string;
  readonly color: number;
  readonly there: number;
  /** Paths of all pieces that use it: more than are `there`. */
  readonly users: readonly string[];
  /** What the build leaves of the same part in other colors, the most first. */
  readonly leftOver: readonly { readonly color: number; readonly count: number }[];
}

export function findShortages(pieces: readonly Needed[], stock: readonly Stock[], names: Pick<PartNames, 'canonical'>): { kinds: number; shortages: Shortage[] } {
  const idOf = (part: string): string => names.canonical(part) ?? part;
  const have = new Map<string, Map<number, number>>();
  for (const { part, color, count } of stock) {
    const id = idOf(part);
    let colors = have.get(id);
    if (!colors) have.set(id, (colors = new Map()));
    colors.set(color, (colors.get(color) ?? 0) + count);
  }
  const need = new Map<string, Map<number, string[]>>();
  for (const { path, part, color } of pieces) {
    const id = idOf(part);
    let colors = need.get(id);
    if (!colors) need.set(id, (colors = new Map()));
    colors.set(color, [...(colors.get(color) ?? []), path]);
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
  return { kinds: [...need.values()].reduce((sum, colors) => sum + colors.size, 0), shortages };
}

export function checkInventory(pieces: readonly Needed[], stock: readonly Stock[], names: PartNames): RuleReport {
  const { kinds, shortages } = findShortages(pieces, stock, names);
  const color = (code: number): string => `${code} (${names.colorName(code)})`;
  const findings = shortages.map(({ part, color: code, there, users, leftOver }): Finding => {
    const other =
      leftOver.length > 0
        ? `Left over of the same part: ${leftOver.slice(0, 5).map((l) => `${l.count} in color ${color(l.color)}`).join(', ')}.`
        : 'None is left over in another color either.';
    return {
      verdict: 'fail',
      pieces: users,
      message: `${users.length - there} short of part ${part} in color ${color(code)}: the build uses ${users.length} (${list(users, 4)}), the inventory has ${there}. ${other}`,
    };
  });
  const missing = shortages.reduce((sum, { users, there }) => sum + users.length - there, 0);
  return report('inventory', `${pieces.length} pieces of ${kinds} kinds needed, ${missing} missing`, findings);
}
