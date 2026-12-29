/** A design: code that places parts, and the sets it may take them from. */
import type { Build } from '../format/build.ts';
import { checkPieces, parseBuild } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { Builder } from './builder.ts';
import type { Stock } from './stock.ts';

export interface Design {
  readonly title: string;
  readonly description: string;
  /** Sets whose pieces it may use, with the number of boxes. */
  readonly sets: readonly { readonly set: string; readonly count: number }[];
  design(b: Builder): void;
}

/** Runs a design. Fails if what comes out is no valid build; `stock.missing()` then tells what the boxes lack. */
export function runDesign(design: Design, library: Library, stock: Stock): Build {
  const b = new Builder(library, stock);
  design.design(b);
  const parsed = parseBuild(b.build(design.title, design.description));
  const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
  if (!parsed.ok || problems.length > 0) throw new Error(`${design.title}: ${JSON.stringify(problems)}`);
  return parsed.build;
}
