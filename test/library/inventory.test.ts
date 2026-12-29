import { describe, expect, it } from 'vitest';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';

// The catalog is rebuilt daily, so nothing here states a count that a correction could change.
const db = openCatalog();
const library = openLibrary();

describe('real sets', () => {
  // Written apart from src/catalog on purpose: one query for sets with one version and no sets inside.
  const direct = db.prepare(`
    WITH box AS (SELECT id FROM inventories WHERE set_num = ?),
    rows AS (
      SELECT part_num, color_id, quantity * (1 - is_spare) n, quantity * is_spare spare
        FROM inventory_parts WHERE inventory_id IN box
      UNION ALL
      SELECT p.part_num, p.color_id, p.quantity * m.quantity, 0
        FROM inventory_minifigs m
        JOIN inventories f ON f.set_num = m.fig_num
        JOIN inventory_parts p ON p.inventory_id = f.id
       WHERE m.inventory_id IN box)
    SELECT part_num part, sum(n) count, sum(spare) spare FROM rows GROUP BY part_num ORDER BY part_num`);

  it.each(['60509-1', '60411-1', '11040-1'])('counts set %s as a direct query does', (set) => {
    const { lines, unmapped, sets, pieces } = countPieces([{ set, count: 2 }], db, library);
    const byPart = new Map<string, { count: number; spare: number }>();
    for (const { part, count, spare } of [...lines.flatMap((l) => l.from), ...unmapped]) {
      const sum = byPart.get(part) ?? { count: 0, spare: 0 };
      byPart.set(part, { count: sum.count + count / 2, spare: sum.spare + spare / 2 });
    }
    const counted = [...byPart].map(([part, sum]) => ({ part, ...sum })).sort((a, b) => (a.part < b.part ? -1 : 1));
    expect(counted).toEqual(direct.all(set).map((row) => ({ ...row })));
    expect(pieces.count).toBe(sets[0]!.listed * 2);
  });

  it('counts any set, and gives only parts and colors that LDraw has', () => {
    const sample = db.prepare('SELECT set_num "set" FROM sets ORDER BY set_num').all().filter((_, i) => i % 100 === 0);
    expect(sample.length).toBeGreaterThan(200);
    for (const { set } of sample as { set: string }[]) {
      const { lines, unmapped, pieces } = countPieces([{ set }], db, library);
      const inLines = lines.reduce((n, l) => n + l.count + l.similar, 0);
      expect(inLines + unmapped.reduce((n, u) => n + u.count, 0), set).toBe(pieces.count);
      for (const { part, color } of lines) {
        expect(library.canonical(part), `${set}: ${part}`).toBe(part);
        expect(library.colors.has(color), `${set}: ${color}`).toBe(true);
      }
    }
  });
});
