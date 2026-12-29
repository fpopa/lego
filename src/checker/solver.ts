/** The linear program solver: HiGHS (MIT), compiled to WebAssembly. Nothing else here knows which one it is. */
import type { Highs } from 'highs';

/** Minimize cost · x, where matrix · x = target and lower <= x <= upper. */
export interface LinearProgram {
  readonly cost: Float64Array;
  readonly lower: Float64Array;
  readonly upper: Float64Array;
  readonly target: Float64Array;
  /** By column: the entries of column j are at `starts[j]` up to `starts[j + 1]`. */
  readonly starts: Int32Array;
  readonly rows: Int32Array;
  readonly values: Float64Array;
}

export interface Solution {
  readonly cost: number;
  readonly x: Float64Array;
  /** Per row: how fast the cost would rise with its target. */
  readonly prices: Float64Array;
}

export type Solver = (program: LinearProgram) => Solution;

let loading: Promise<Highs> | undefined;

/** Loaded on first use, so that whoever does not need it does not wait for it. */
export async function loadSolver(): Promise<Solver> {
  // Its types describe the CommonJS file; the module that is loaded has the function as `default`.
  loading ??= import('highs').then((m) => (m.default as unknown as () => Promise<Highs>)());
  const highs = await loading;
  return ({ cost, lower, upper, target, starts, rows, values }) => {
    const [numCols, numRows] = [cost.length, target.length];
    const source = {
      numCols,
      numRows,
      colCost: cost,
      colLower: lower,
      colUpper: upper,
      rowLower: target,
      rowUpper: target,
      matrix: { format: 'csc' as const, numRows, numCols, starts, indices: rows, values },
    };
    return highs.withModel(source, (model) => {
      model.options.set({ output_flag: false });
      model.run();
      const status = model.getModelStatus();
      if (status !== highs.constants.modelStatus.optimal) throw new Error(`The solver stopped without an answer: status ${status}`);
      const { colValue, rowDual } = model.getSolution();
      return { cost: model.getObjectiveValue(), x: colValue, prices: rowDual };
    });
  };
}
