/** Writes an inventory as Markdown for people: what there is, and what is missing. */
import type { Library } from '../ldraw/library.ts';
import type { Inventory, Line, Unmapped } from './inventory.ts';
import { KINDS } from './kinds.ts';

export function describeInventory(inventory: Inventory, library: Library): string {
  const { sets, lines, unmapped, pieces } = inventory;
  const out: string[] = [];
  const table = (title: string, head: string[], rows: (string | number)[][]) => {
    if (rows.length === 0) return;
    out.push('', `## ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`);
    for (const row of rows) out.push(`| ${row.map((cell) => String(cell).replaceAll('|', '/')).join(' | ')} |`);
  };

  const sources = new Set([...lines.flatMap((l) => l.from.map((f) => f.part)), ...unmapped.map((u) => u.part)]);
  const all = [...lines, ...unmapped];
  const colors = new Set(all.flatMap((l) => l.color ?? []));
  out.push(
    `${pieces.count} pieces, and ${pieces.spare} spare. ${sources.size} different parts, drawn by ${new Set(lines.map((l) => l.part)).size} LDraw parts, in ${colors.size} colors.`,
    `Of the pieces ${sum(lines, 'count')} are exactly what LDraw draws, ${sum(lines, 'similar')} are similar, ${sum(unmapped, 'count')} have no shape or color there.`,
  );
  if (pieces.unsure > 0) out.push(`${pieces.unsure} more are in some versions of these sets only.`);
  out.push(`Catalog of ${inventory.catalog}.`);

  table('Sets', ['Set', 'Name', 'Boxes', 'Listed', 'Counted', 'Unsure', 'Spare'],
    sets.map((s) => [s.set, s.name, s.boxes, s.listed, s.count, s.unsure, s.spare]));

  const kinds = KINDS.map((kind) => {
    const own = all.filter((l) => l.kind === kind);
    return [kind, new Set(own.map((l) => l.part)).size, owned(own)];
  });
  table('By kind', ['Kind', 'Parts', 'Pieces'], kinds.filter((row) => row[1] !== 0));

  const byColor = Map.groupBy(all, (l) => l.colorName);
  table('By color', ['Color', 'Parts', 'Pieces'],
    [...byColor].map(([name, own]) => [spaced(name), own.length, owned(own)] as [string, number, number]).sort((a, b) => b[2] - a[2]));

  table('No LDraw shape or color', ['Part', 'Name', 'Color', 'Pieces', 'Why'],
    unmapped.map((u) => [u.part, u.name, spaced(u.colorName), u.count, u.ldraw === undefined ? u.reason : `not in the library: ${u.ldraw}`]));

  table('Drawn by a similar part', ['Part', 'Name', 'Color', 'Pieces', 'LDraw part', 'Match'],
    lines.flatMap((l) => l.from.filter((f) => f.match !== 'exact').map((f) => [f.part, f.name, spaced(l.colorName), f.count, l.part, f.match])));

  const byPart = [...Map.groupBy(lines, (l) => l.part).values()];
  table('Connections not described', ['LDraw part', 'Name', 'Pieces'],
    byPart.filter(([line]) => library.connections(line!.part).length === 0).map((own) => [own[0]!.part, own[0]!.name, owned(own)]));

  return `${out.join('\n')}\n`;
}

/** Every piece a build may rely on, by kind and shape, each with its colors: to choose a design by what there is. */
export function listPieces({ lines }: Inventory, library: Library): string {
  const out: string[] = [];
  for (const kind of KINDS) {
    const parts = [...Map.groupBy(lines.filter((l) => l.kind === kind && l.count > 0), (l) => l.part).values()];
    if (parts.length === 0) continue;
    out.push(...(out.length > 0 ? [''] : []), `## ${kind}`, '');
    for (const own of parts.sort((a, b) => sum(b, 'count') - sum(a, 'count'))) {
      const { part, name } = own[0]!;
      const colors = [...own].sort((a, b) => b.count - a.count).map((l) => `${l.count} ${spaced(l.colorName)} (${l.color})`);
      const unknown = library.connections(part).length === 0 ? '; connections not described' : '';
      out.push(`- ${part} ${name.replaceAll(/ +/g, ' ')}: ${colors.join(', ')}${unknown}`);
    }
  }
  return `${out.join('\n')}\n`;
}

function owned(rows: readonly (Line | Unmapped)[]): number {
  return rows.reduce((n, row) => n + row.count + ('similar' in row ? row.similar : 0), 0);
}

function sum<K extends string>(rows: readonly Record<K, number>[], key: K): number {
  return rows.reduce((n, row) => n + row[key], 0);
}

function spaced(name: string): string {
  return name.replaceAll('_', ' ');
}
