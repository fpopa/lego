/** At which step the user is in each build, kept beside the list of sets. Node only. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { keepJson } from './keep.ts';
import { mySetsPath } from './my-sets.ts';

const place = z.object({ step: z.int().min(1), of: z.int().min(1) }).refine(({ step, of }) => step <= of);
export type Place = z.infer<typeof place>;

export class Places {
  readonly #path: string;

  constructor(path = join(dirname(mySetsPath()), 'places.json')) {
    this.#path = path;
  }

  /** Nothing when the build has another number of steps by now, or nobody has started it. */
  of(build: string, steps: number): number | undefined {
    const at = this.#all()[build];
    return at?.of === steps ? at.step : undefined;
  }

  put(build: string, at: unknown): void {
    keepJson(this.#path, { ...this.#all(), [build]: place.parse(at) });
  }

  /** Unlike the list of sets it is no loss when it cannot be read: one looks for the step again. */
  #all(): Record<string, Place> {
    try {
      return z.record(z.string(), place).parse(JSON.parse(readFileSync(this.#path, 'utf8')));
    } catch {
      return {};
    }
  }
}
