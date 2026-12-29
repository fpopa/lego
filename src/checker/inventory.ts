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

export function checkInventory(pieces: readonly Needed[], stock: readonly Stock[], names: PartNames): RuleReport {
  const idOf = (part: string): string => names.canonical(part) ?? part;
  const have = new Map<string, Map<number, number>>();
  for (const { part, color, count } of stock) {
    const id = idOf(part);
    let colors = have.get(id);
    if (!colors) have.set(id, (colors = new Map()));
    colors.set(color, (colors.get(color) ?? 0) + count);
  }
  const need = new Map<string, Map<number, Needed[]>>();
  for (const piece of pieces) {
    const id = idOf(piece.part);
    let colors = need.get(id);
    if (!colors) need.set(id, (colors = new Map()));
    colors.set(piece.color, [...(colors.get(piece.color) ?? []), piece]);
  }

  const color = (code: number): string => `${code} (${names.colorName(code)})`;
  const findings: Finding[] = [];
  let missing = 0;
  for (const [id, colors] of need) {
    for (const [code, users] of colors) {
      const there = have.get(id)?.get(code) ?? 0;
      const short = users.length - there;
      if (short <= 0) continue;
      missing += short;
      const spare = [...(have.get(id) ?? [])]
        .map(([c, count]) => ({ c, left: count - (colors.get(c)?.length ?? 0) }))
        .filter(({ left }) => left > 0)
        .sort((p, q) => q.left - p.left);
      const other =
        spare.length > 0
          ? `Left over of the same part: ${spare.slice(0, 5).map(({ c, left }) => `${left} in color ${color(c)}`).join(', ')}.`
          : 'None is left over in another color either.';
      findings.push({
        verdict: 'fail',
        pieces: users.map((u) => u.path),
        message: `${short} short of part ${id} in color ${color(code)}: the build uses ${users.length} (${list(users.map((u) => u.path), 4)}), the inventory has ${there}. ${other}`,
      });
    }
  }
  const kinds = [...need.values()].reduce((sum, colors) => sum + colors.size, 0);
  return report('inventory', `${pieces.length} pieces of ${kinds} kinds needed, ${missing} missing`, findings);
}
