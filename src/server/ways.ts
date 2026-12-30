/** The ways in of a build, without holding up the server: a second for most, but no end in sight for some. Node only. */
import { Worker } from 'node:worker_threads';
import type { Build } from '../format/build.ts';

export class Ways {
  readonly #limit: number;
  #last: { build: string; json: Promise<string>; worker: Worker } | undefined;

  /** `limit` in ms: after that it gives up. */
  constructor(limit = 60_000) {
    this.#limit = limit;
  }

  /** What `waysIn` gives, as JSON. Kept for as long as the build stays the same. */
  of(build: Build): Promise<string> {
    const text = JSON.stringify(build);
    if (this.#last?.build === text) return this.#last.json;
    this.stop();
    const worker = new Worker(new URL('./ways-worker.ts', import.meta.url), { workerData: build });
    const json = new Promise<string>((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`"${build.title}": how the pieces go in was not worked out within ${this.#limit / 1000} s, so its steps have no arrows`));
        void worker.terminate();
      }, this.#limit);
      worker.once('message', done);
      worker.once('error', fail);
      worker.once('exit', () => {
        clearTimeout(timer);
        fail(new Error('Stopped'));
      });
    });
    this.#last = { build: text, json, worker };
    return json;
  }

  stop(): void {
    void this.#last?.worker.terminate();
    this.#last = undefined;
  }
}
