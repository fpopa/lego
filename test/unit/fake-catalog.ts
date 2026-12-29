import { DatabaseSync } from 'node:sqlite';

/** What the tests vary; every row is written as the catalog's columns are. */
export interface FakeCatalog {
  /** Part number, and its category when that matters. */
  parts: Record<string, number>;
  /** Set or minifigure -> versions -> "part color quantity", with "spare" after it, or "in number quantity". */
  inventories: Record<string, Record<number, string[]>>;
  /** "P child parent" */
  relations?: string[];
  /** Rebrickable part -> LDraw ids, the preferred first. */
  ldraw?: Record<string, string[]>;
  /** Listed sizes that differ from 0. */
  listed?: Record<string, number>;
}

/** Red (4) is LDraw's 4 and Trans-Red (41) its 36, as in the real tables; 9999 has no counterpart. */
export function fakeCatalog({ parts, inventories, relations = [], ldraw = {}, listed = {} }: FakeCatalog): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE rb_db_lov(key TEXT, value TEXT);
    CREATE TABLE sets(set_num TEXT PRIMARY KEY, name TEXT, year INTEGER, num_parts INTEGER);
    CREATE TABLE parts(part_num TEXT PRIMARY KEY, name TEXT, part_cat_id INTEGER);
    CREATE TABLE colors(id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE inventories(id INTEGER PRIMARY KEY, version INTEGER, set_num TEXT);
    CREATE TABLE inventory_parts(inventory_id INTEGER, part_num TEXT, color_id INTEGER, quantity INTEGER, is_spare INTEGER);
    CREATE TABLE inventory_minifigs(inventory_id INTEGER, fig_num TEXT, quantity INTEGER);
    CREATE TABLE inventory_sets(inventory_id INTEGER, set_num TEXT, quantity INTEGER);
    CREATE TABLE part_relationships(rel_type TEXT, child_part_num TEXT, parent_part_num TEXT);
    CREATE TABLE part_mappings(part_num TEXT, ext_system TEXT, ext_id TEXT, is_export_id INTEGER, is_import_id INTEGER);
    CREATE TABLE color_mappings(id INTEGER, ext_system TEXT, ext_id INTEGER, is_export_id INTEGER);
    INSERT INTO rb_db_lov VALUES ('data_timestamp', '1798502400');
    INSERT INTO colors VALUES (4, 'Red'), (41, 'Trans-Red'), (9999, '[No Color/Any Color]');
    INSERT INTO color_mappings VALUES (4, 'LD', 4, 1), (4, 'BL', 5, 1), (41, 'LD', 36, 1), (4, 'LD', 256, 0);
  `);
  const insert = (table: string, ...values: (string | number)[]) =>
    db.prepare(`INSERT INTO ${table} VALUES (${values.map(() => '?').join()})`).run(...values);

  for (const [part, category] of Object.entries(parts)) insert('parts', part, `Name of ${part}`, category);
  for (const relation of relations) insert('part_relationships', ...relation.split(' '));
  for (const [part, ids] of Object.entries(ldraw)) {
    ids.forEach((id, i) => insert('part_mappings', part, 'LD', id, i === 0 ? 1 : 0, 1));
  }
  let id = 0;
  for (const [number, versions] of Object.entries(inventories)) {
    if (!number.startsWith('fig-')) insert('sets', number, `Set ${number}`, 2020, listed[number] ?? 0);
    for (const [version, rows] of Object.entries(versions)) {
      insert('inventories', ++id, Number(version), number);
      for (const row of rows) {
        const [a, b, c, spare] = row.split(' ') as [string, string, string, string?];
        if (a === 'in') insert(b.startsWith('fig-') ? 'inventory_minifigs' : 'inventory_sets', id, b, Number(c));
        else insert('inventory_parts', id, a, Number(b), Number(c), spare ? 1 : 0);
      }
    }
  }
  return db;
}
