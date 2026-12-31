/** Finds the LDraw part that draws a Rebrickable part. */
import type { DatabaseSync } from 'node:sqlite';
import type { Library } from '../ldraw/library.ts';

/** What is needed of the part library. */
export type Shapes = Pick<Library, 'canonical' | 'info'> & { readonly colors: ReadonlyMap<number, { readonly name: string }> };

/**
 * How well the LDraw part stands for the piece:
 * - `exact`: it is that piece.
 * - `print`: the piece has a print or pattern that LDraw does not have; this is the shape without it.
 * - `mold`: LDraw lacks this version of the mold; this is another one of the same part.
 * - `assembly`: legs or a torso with arms and hands, which LDraw draws in one color. The real one may
 *   have others, and a print.
 */
export type Match = 'exact' | 'print' | 'mold' | 'assembly';

export interface Shape {
  /** LDraw id, never a renamed or second number: `Library.canonical`. */
  readonly part: string;
  readonly match: Match;
  /**
   * Where `part` has a print or colors of its own: the part without them, and how the piece matches that. It is what
   * LDraw had for the piece before it drew this one, and it draws more of them every few months.
   */
  readonly plain?: Omit<Shape, 'plain'>;
}

/**
 * Rebrickable has a number for every combination of colors of a minifigure's legs and torso, and maps
 * only some to LDraw. The numbers follow a scheme; the sorts left out here have another shape (peg legs,
 * long legs, one-piece arms).
 */
const ASSEMBLIES: readonly (readonly [RegExp, string])[] = [
  [/^970[cdl]\d/, '73200b'],
  [/^973[cdefgh]\d/, '76382'],
];

export class ShapeFinder {
  readonly #library: Shapes;
  readonly #sql;
  readonly #found = new Map<string, Shape | undefined>();

  constructor(db: DatabaseSync, library: Shapes) {
    this.#library = library;
    this.#sql = {
      ids: db.prepare(`
        SELECT ext_id id FROM part_mappings
        WHERE part_num = ? AND ext_system = 'LD' AND (is_export_id OR is_import_id) ORDER BY is_export_id DESC, ext_id`),
      color: db.prepare(`SELECT ext_id code FROM color_mappings WHERE id = ? AND ext_system = 'LD' AND is_export_id`),
      plain: db.prepare(`
        SELECT parent_part_num part FROM part_relationships WHERE child_part_num = ? AND rel_type IN ('P', 'T') ORDER BY 1`),
      molds: db.prepare(`
        SELECT parent_part_num part FROM part_relationships WHERE child_part_num = ?1 AND rel_type = 'M'
        UNION SELECT child_part_num FROM part_relationships WHERE parent_part_num = ?1 AND rel_type = 'M' ORDER BY 1`),
    };
  }

  /** LDraw's code for a Rebrickable color. */
  color(id: number): number | undefined {
    const code = this.#sql.color.get(id)?.['code'] as number | undefined;
    return code !== undefined && this.#library.colors.has(code) ? code : undefined;
  }

  part(part: string): Shape | undefined {
    if (!this.#found.has(part)) this.#found.set(part, this.#find(part));
    return this.#found.get(part);
  }

  /** LDraw's number for a part that the library does not have, mostly parts LDraw has not released yet. */
  missingId(part: string): string | undefined {
    // "n/a" and "n/k" stand for no number.
    return this.#ids(part).find((id) => !id.includes('/'));
  }

  #find(part: string): Shape | undefined {
    const plain = this.#related(this.#sql.plain, part);
    const own = this.#exact(part);
    // A few prints are mapped to the part without the print.
    if (own !== undefined && plain.some((p) => this.#exact(p) === own)) return { part: own, match: 'print' };

    const unprinted = this.#unprinted(plain);
    if (own !== undefined) {
      const without = unprinted?.plain ?? unprinted ?? this.#assembly(part);
      return { part: own, match: 'exact', ...(without && without.part !== own && { plain: { part: without.part, match: without.match } }) };
    }
    if (unprinted) return unprinted;
    const mold = this.#otherMold(part);
    return mold === undefined ? this.#assembly(part) : { part: mold, match: 'mold' };
  }

  /** As the first of these parts that has a shape. */
  #unprinted(plain: readonly string[]): Shape | undefined {
    for (const p of plain) {
      const shape = this.part(p);
      if (shape) return { ...shape, match: shape.match === 'exact' ? 'print' : shape.match };
    }
    return undefined;
  }

  #assembly(part: string): Shape | undefined {
    const assembly = ASSEMBLIES.find(([number]) => number.test(part));
    const drawn = assembly && this.#library.canonical(assembly[1]);
    return drawn === undefined ? undefined : { part: drawn, match: 'assembly' };
  }

  #exact(part: string): string | undefined {
    // Last the number itself: Rebrickable numbers its parts as LDraw does unless it has a mapping.
    for (const id of [...this.#ids(part), part.toLowerCase()]) {
      const found = this.#library.canonical(id);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** The nearest mold with a shape. Relations go from any version to any other, so all are followed. */
  #otherMold(part: string): string | undefined {
    const seen = new Set([part]);
    for (const at of seen) {
      for (const other of this.#related(this.#sql.molds, at)) {
        if (seen.has(other)) continue;
        const found = this.#exact(other);
        if (found !== undefined) return found;
        seen.add(other);
      }
    }
    return undefined;
  }

  #ids(part: string): string[] {
    return this.#sql.ids.all(part).map((row) => (row['id'] as string).toLowerCase());
  }

  #related(query: ReturnType<DatabaseSync['prepare']>, part: string): string[] {
    return query.all(part).map((row) => row['part'] as string);
  }
}
