/** The sets someone owns, kept in a file of their own on this computer, outside the repo. Node only. */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import type { SetContents, SetInfo } from '../catalog/contents.ts';
import { keepJson } from './keep.ts';

/** The most boxes of one set that make sense: more is a slip of the finger. */
export const MOST_BOXES = 99;

const file = z.strictObject({
  version: z.literal(1),
  sets: z.array(z.strictObject({ set: z.string().min(1), boxes: z.int().min(1).max(MOST_BOXES), use: z.boolean().optional() })),
});

export interface MySet {
  /** The catalog's number, such as "60411-1". */
  readonly set: string;
  readonly boxes: number;
  /** False when the user switched it off: it stays on the list, but its pieces count nowhere. In use when left out. */
  readonly use?: boolean | undefined;
}

export function isInUse({ use }: Pick<MySet, 'use'>): boolean {
  return use !== false;
}

/** In the home folder, or where BRICK_SETS_FILE says, so that tests and trials have a list of their own. */
export function mySetsPath(): string {
  return resolve(process.env['BRICK_SETS_FILE'] ?? join(homedir(), '.brick-builds', 'sets.json'));
}

export class MySets {
  readonly #path: string;

  constructor(path = mySetsPath()) {
    this.#path = path;
  }

  /** In the order they were added. Read again each time, since another window may have changed it. */
  all(): MySet[] {
    let text: string;
    try {
      text = readFileSync(this.#path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    // A damaged list is never taken for an empty one: the next change would then overwrite it.
    try {
      return file.parse(JSON.parse(text)).sets;
    } catch (error) {
      const why = error instanceof z.ZodError ? z.prettifyError(error) : (error as Error).message;
      throw new Error(`${this.#path} is not a list of sets, and is left as it is: ${why}`);
    }
  }

  /** Sets how many boxes there are of a set, new or not. With 0 it is taken off the list. Its switch stays as it is, unless `use` is given. */
  put(set: string, boxes: number, use?: boolean): MySet[] {
    if (!Number.isInteger(boxes) || boxes < 0 || boxes > MOST_BOXES) throw new RangeError(`${boxes} is not a number of boxes from 0 to ${MOST_BOXES}`);
    const old = this.all();
    const at = old.findIndex((s) => s.set === set);
    // Written only when it is off, so that a list without switches stays as it always was.
    const mine: MySet = { set, boxes, ...((use ?? old[at]?.use) === false && { use: false }) };
    return this.#keep(at < 0 ? [...old, mine] : old.with(at, mine));
  }

  /** Switches the pieces of a set on the list on or off. Throws a RangeError when it is not on the list. */
  switch(set: string, use: boolean): MySet[] {
    const mine = this.all().find((s) => s.set === set);
    if (!mine) throw new RangeError(`${set} is not on your list`);
    return this.put(set, mine.boxes, use);
  }

  #keep(sets: readonly MySet[]): MySet[] {
    const kept = sets.filter((s) => s.boxes > 0);
    keepJson(this.#path, { version: 1, sets: kept });
    return kept;
  }
}

/** What the catalog says to a number someone typed. */
export type LookUp =
  | { readonly found: true; readonly set: SetInfo; readonly others: readonly SetInfo[] }
  | { readonly found: false; readonly message: string };

/** `others` are sets sold under the same box number, as the figures of a series are. */
export function lookUp(typed: string, catalog: SetContents): LookUp {
  const number = typed.trim();
  if (!/^[\w.]+(-\d+)?$/.test(number)) {
    return { found: false, message: number === '' ? 'Type the number on the box, such as 60411.' : `"${number}" is not a set number. It is the number on the box, such as 60411.` };
  }
  const set = catalog.find(number);
  if (!set) {
    return { found: false, message: `The catalog has no set ${number}. Check the number on the box; very new sets can take a while to appear.` };
  }
  if (catalog.versions(set.set).length === 0) {
    return { found: false, message: `The catalog knows ${set.set}, ${set.name}, but not yet which pieces are in it.` };
  }
  const others = catalog.sharing(set.set).filter((n) => n !== set.set).map((n) => catalog.find(n)!);
  return { found: true, set, others };
}
