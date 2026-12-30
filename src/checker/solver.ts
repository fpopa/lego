/** The linear program solver: HiGHS (MIT), compiled to WebAssembly. Nothing else here knows which one it is. */
import type { Highs } from 'highs';

/** Minimize cost · x, where matrix · x = target and lower <= x <= upper. */
export interface LinearProgram {
  readonly cost: Float64Array;
  /** By column: the entries of column j are at `starts[j]` up to `starts[j + 1]`. */
  readonly starts: Int32Array;
  readonly rows: Int32Array;
  readonly values: Float64Array;
  readonly lower: Float64Array;
  readonly upper: Float64Array;
  /** One for each row. */
  readonly target: Float64Array;
}

/** Not exact: whoever relies on it has to check it. */
export interface Solution {
  /** Of every column. */
  readonly values: Float64Array;
  /** Per row: how fast the cost would rise with its target. */
  readonly prices: Float64Array;
}

/** Undefined when the solver finds no answer, which is a fault of its arithmetic: here there always is one. */
export type Solver = (program: LinearProgram) => Solution | undefined;

/** Up to so many rows simplex is the quicker way. Beyond, it can take a thousand times longer. */
const SMALL = 300;
/** Of simplex, before it is given up. A limit in seconds would make the answer depend on the machine. */
const STEPS = 2000;

let loading: Promise<Highs> | undefined;

/** Loaded on first use, so that whoever does not need it does not wait for it. */
export async function loadSolver(): Promise<Solver> {
  // Its types describe the CommonJS file; the module that is loaded has the function as `default`.
  loading ??= import('highs').then((m) => (m.default as unknown as () => Promise<Highs>)());
  const highs = await loading;
  const { optimal, unknown } = highs.constants.modelStatus;
  return ({ cost, starts, rows, values, lower, upper, target }) => {
    const [numRows, numCols] = [target.length, cost.length];
    const model = highs.createModel({
      numCols,
      numRows,
      colCost: cost,
      colLower: lower,
      colUpper: upper,
      rowLower: target,
      rowUpper: target,
      matrix: { format: 'csc', numRows, numCols, starts, indices: rows, values },
    });
    const attempt = (options: Parameters<typeof model.options.set>[0]): Solution | undefined => {
      model.options.set({ output_flag: false, ...options });
      try {
        model.run();
      } catch {
        return undefined;
      }
      const status = model.getModelStatus();
      // `unknown`: it stopped close to an answer. That may be good enough.
      if (status !== optimal && status !== unknown) return undefined;
      const { colValue, rowDual } = model.getSolution();
      return { values: colValue, prices: rowDual };
    };
    try {
      const quick = numRows <= SMALL ? attempt({ solver: 'simplex', simplex_iteration_limit: STEPS }) : undefined;
      if (quick) return quick;
      model.clearSolver();
      // Moving on from an inner point to a corner would take most of the time, and any answer will do.
      return attempt({ solver: 'ipm', run_crossover: 'off' });
    } finally {
      model.dispose();
    }
  };
}
