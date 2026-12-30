/** A design: code that places parts, and the sets it may take them from. */
import type { Build } from '../format/build.ts';
import { checkPieces, parseBuild } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { Builder } from './builder.ts';
import type { Live } from './live.ts';
import { pace, type Along } from './pace.ts';
import type { Stock } from './stock.ts';

export interface Design {
  readonly title: string;
  readonly description: string;
  /** Sets whose pieces it may use, with the number of boxes. */
  readonly sets: readonly { readonly set: string; readonly count: number }[];
  /** Splits steps with more pieces than this. Left out: the steps stay as they are. */
  readonly perStep?: number;
  /**
   * For a step with this title: where along a line of your own a place is. Its pieces then go on from the start of the
   * line to its end, each right after those under it, rather than layer by layer: a wide wall locks as it grows.
   */
  readonly along?: Along;
  design(b: Builder): void;
}

/**
 * Runs a design. Fails if what comes out is no valid build; `stock.missing()` then tells what the boxes lack.
 * `live` hears of every piece as it is placed.
 */
export function runDesign(design: Design, library: Library, stock: Stock, live?: Live): Build {
  const b = new Builder(library, stock, live);
  design.design(b);
  const drawn = b.build(design.title, design.description);
  const parsed = parseBuild(design.perStep ? pace(drawn, library, design.perStep, design.along, live?.memory) : drawn);
  const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
  if (!parsed.ok || problems.length > 0) throw new Error(`${design.title}: ${JSON.stringify(problems)}`);
  return parsed.build;
}
