/** The linear program solver: HiGHS (MIT), compiled to WebAssembly. Nothing else here knows which one it is. */
import type { Highs } from 'highs';

/** Minimize cost · x, where matrix · x = target and lower <= x <= upper. */
export interface LinearProgram {
  readonly cost: Float64Array;
  /** Rows of the matrix. */
  readonly height: number;
  /** By column: the entries of column j are at `starts[j]` up to `starts[j + 1]`. */
  readonly starts: Int32Array;
  readonly rows: Int32Array;
  readonly values: Float64Array;
}

/** What changes from one question about a program to the next. */
export interface Limits {
  readonly lower: Float64Array;
  readonly upper: Float64Array;
  readonly target: Float64Array;
}

export interface Solution {
  readonly cost: number;
  /** Per row: how fast the cost would rise with its target. */
  readonly prices: Float64Array;
}

export interface OpenProgram {
  /** Starts from the answer before, so a small change is answered quickly. */
  /** Undefined when the solver finds no answer, which is a fault of its arithmetic: there always is one. */
  solve(limits: Limits): Solution | undefined;
  /** Frees its memory, which nothing else does. */
  close(): void;
}

export type Solver = (program: LinearProgram) => OpenProgram;

/** Of simplex, before it is given up. A limit in seconds would make the answer depend on the machine. */
const STEPS = 1000;

let loading: Promise<Highs> | undefined;

/** Loaded on first use, so that whoever does not need it does not wait for it. */
export async function loadSolver(): Promise<Solver> {
  // Its types describe the CommonJS file; the module that is loaded has the function as `default`.
  loading ??= import('highs').then((m) => (m.default as unknown as () => Promise<Highs>)());
  const highs = await loading;
  return ({ cost, height, starts, rows, values }) => {
    const numCols = cost.length;
    const none = new Float64Array(height);
    const zero = new Float64Array(numCols);
    const model = highs.createModel({
      numCols,
      numRows: height,
      colCost: cost,
      colLower: zero,
      colUpper: zero,
      rowLower: none,
      rowUpper: none,
      matrix: { format: 'csc', numRows: height, numCols, starts, indices: rows, values },
    });
    model.options.set({ output_flag: false });
    const attempt = (options: Parameters<typeof model.options.set>[0]): boolean => {
      model.options.set(options);
      try {
        model.run();
      } catch {
        return false;
      }
      return model.getModelStatus() === highs.constants.modelStatus.optimal;
    };
    const every = (n: number) => ({ kind: 'range', from: 0, to: n - 1 }) as const;
    return {
      solve({ lower, upper, target }) {
        model.changeColsBounds(every(numCols), lower, upper);
        model.changeRowsBounds(every(height), target, target);
        // From the last answer by simplex: most often a few steps. When it takes many, or gets
        // stuck, afresh by the other method.
        const found =
          attempt({ solver: 'simplex', presolve: 'off', simplex_iteration_limit: STEPS }) ||
          (model.clearSolver(), attempt({ solver: 'ipm', presolve: 'on', simplex_iteration_limit: 20 * STEPS }));
        return found ? { cost: model.getObjectiveValue(), prices: model.getSolution().rowDual } : undefined;
      },
      close: () => model.dispose(),
    };
  };
}
