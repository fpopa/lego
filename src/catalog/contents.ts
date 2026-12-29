/** What the catalog says is in a box, in Rebrickable's own part numbers and colors. */
import type { DatabaseSync } from 'node:sqlite';

export interface Amount {
  /** In the box whichever version of the set it is. */
  count: number;
  /** In some versions of the set only. */
  unsure: number;
  /** Extra pieces that the catalog marks as spare. */
  spare: number;
}

export interface Item extends Amount {
  readonly part: string;
  readonly color: number;
}

export interface SetInfo {
  /** The catalog's number, such as "60411-1". */
  readonly set: string;
  readonly name: string;
  readonly year: number;
  /** Its size as the catalog lists it: minifigures counted, spares and sets inside it not. */
  readonly listed: number;
}

/** Items by part and color. */
type Contents = Map<string, Item>;

export class SetContents {
  readonly #db: DatabaseSync;
  readonly #sql;

  constructor(db: DatabaseSync) {
    this.#db = db;
    this.#sql = {
      set: db.prepare('SELECT set_num "set", name, year, num_parts listed FROM sets WHERE set_num = ? COLLATE NOCASE'),
      siblings: db.prepare(`SELECT set_num FROM sets WHERE substr(set_num, 1, length(?1) + 1) = ?1 || '-' ORDER BY length(set_num), set_num`),
      inventories: db.prepare('SELECT id, version FROM inventories WHERE set_num = ? ORDER BY version'),
      parts: db.prepare('SELECT part_num part, color_id color, quantity, is_spare spare FROM inventory_parts WHERE inventory_id = ?'),
      inside: db.prepare(`
        SELECT fig_num num, quantity FROM inventory_minifigs WHERE inventory_id = ?1
        UNION ALL SELECT set_num, quantity FROM inventory_sets WHERE inventory_id = ?1`),
    };
  }

  /** Finds a set by the number on its box ("60411") or the catalog's ("60411-1"). */
  find(number: string): SetInfo | undefined {
    const wanted = number.trim();
    return (this.#sql.set.get(wanted) ?? this.#sql.set.get(`${wanted}-1`)) as SetInfo | undefined;
  }

  /** The catalog's numbers for every set sold under one box number: "71027-1", "71027-2", ... */
  sharing(number: string): string[] {
    return this.#sql.siblings.all(number.trim().replace(/-\d+$/, '')).map((row) => row['set_num'] as string);
  }

  /** The versions of a set's inventory that list anything. */
  versions(set: string): number[] {
    return this.#inventories(set).map((i) => i.version);
  }

  /**
   * Everything in one box: its parts, those of its minifigures, and of the sets inside it. Without a
   * `version`, a piece counts as far as all versions have it, and the rest is unsure.
   */
  read(set: string, version?: number): Item[] {
    return [...this.#read(set, version, []).values()];
  }

  #inventories(number: string): { id: number; version: number }[] {
    const all = this.#sql.inventories.all(number) as { id: number; version: number }[];
    return all.filter(({ id }) => this.#sql.parts.get(id) !== undefined || this.#sql.inside.get(id) !== undefined);
  }

  #read(number: string, version: number | undefined, outer: readonly string[]): Contents {
    if (outer.includes(number)) throw new Error(`The catalog has set ${number} inside itself: ${[...outer, number].join(' > ')}`);
    const wanted = this.#inventories(number).filter((i) => version === undefined || i.version === version);
    return inEveryVersion(wanted.map(({ id }) => this.#readOne(id, [...outer, number])));
  }

  #readOne(inventory: number, outer: readonly string[]): Contents {
    const contents: Contents = new Map();
    for (const row of this.#sql.parts.all(inventory) as { part: string; color: number; quantity: number; spare: number }[]) {
      const amount = { count: row.spare ? 0 : row.quantity, unsure: 0, spare: row.spare ? row.quantity : 0 };
      add(contents, row, amount, 1);
    }
    for (const { num, quantity } of this.#sql.inside.all(inventory) as { num: string; quantity: number }[]) {
      for (const item of this.#read(num, undefined, outer).values()) add(contents, item, item, quantity);
    }
    return contents;
  }
}

function add(to: Contents, { part, color }: { part: string; color: number }, amount: Amount, times: number): void {
  const key = `${part} ${color}`;
  let item = to.get(key);
  if (!item) to.set(key, (item = { part, color, count: 0, unsure: 0, spare: 0 }));
  addAmount(item, amount, times);
}

export function addAmount(to: Amount, amount: Amount, times = 1): void {
  to.count += amount.count * times;
  to.unsure += amount.unsure * times;
  to.spare += amount.spare * times;
}

function inEveryVersion(versions: readonly Contents[]): Contents {
  if (versions.length === 1) return versions[0]!;
  const all: Contents = new Map();
  for (const key of new Set(versions.flatMap((v) => [...v.keys()]))) {
    const found = versions.map((v) => v.get(key));
    const { part, color } = found.find((item) => item !== undefined)!;
    const count = Math.min(...found.map((item) => item?.count ?? 0));
    const most = Math.max(...found.map((item) => (item ? item.count + item.unsure : 0)));
    all.set(key, { part, color, count, unsure: most - count, spare: Math.max(...found.map((item) => item?.spare ?? 0)) });
  }
  return all;
}
