/** The builds that the user does not want to see, kept beside the list of sets. Node only. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { keepJson } from './keep.ts';
import { mySetsPath } from './my-sets.ts';

const file = z.strictObject({ version: z.literal(1), builds: z.array(z.string().min(1)) });

export class Dismissed {
  readonly #path: string;

  constructor(path = join(dirname(mySetsPath()), 'dismissed.json')) {
    this.#path = path;
  }

  /** Names of builds, the last one dismissed first. Read again each time, since another device may have changed it. */
  all(): string[] {
    let text: string;
    try {
      text = readFileSync(this.#path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    // As with the sets: a damaged list is never taken for an empty one.
    try {
      return file.parse(JSON.parse(text)).builds;
    } catch (error) {
      const why = error instanceof z.ZodError ? z.prettifyError(error) : (error as Error).message;
      throw new Error(`${this.#path} is not a list of dismissed builds, and is left as it is: ${why}`);
    }
  }

  put(build: string, dismissed: boolean): void {
    const others = this.all().filter((name) => name !== build);
    keepJson(this.#path, { version: 1, builds: dismissed ? [build, ...others] : others });
  }
}
