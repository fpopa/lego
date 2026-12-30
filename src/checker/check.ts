/** Checks a build: the one way in. What each rule means, and when not to trust it: docs/checker.md. */
import { flattenBuild, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { checkCollision } from './collision.ts';
import { checkConnection, findLinks } from './connection.ts';
import { checkInventory, type Stock } from './inventory.ts';
import { checkOrder, findWaysIn, type WayIn } from './order.ts';
import { RULES, worst, type RuleName, type RuleReport, type Verdict } from './report.ts';
import { Scene } from './scene.ts';
import { loadSolver } from './solver.ts';
import { checkStability } from './stability.ts';
import { findStages } from './stages.ts';

export interface CheckReport {
  /** The worst of the rules'. */
  readonly verdict: Verdict;
  /** One for each rule that was asked for, in the order of `RULES`. */
  readonly rules: readonly RuleReport[];
}

export interface CheckOptions {
  /** Left out: all, with `inventory` only when there is a list to compare with. */
  readonly rules?: readonly RuleName[];
  /** The pieces there are. */
  readonly inventory?: readonly Stock[];
}

/** The build must have passed `parseBuild` and `checkPieces`. */
export async function checkBuild(build: Build, library: Library, options: CheckOptions = {}): Promise<CheckReport> {
  const { inventory } = options;
  const wanted = new Set(options.rules ?? RULES.filter((r) => r !== 'inventory' || inventory));
  const parts = flattenBuild(build);
  const reports: RuleReport[] = [];
  if (RULES.some((r) => r !== 'inventory' && wanted.has(r))) {
    const scene = new Scene(parts, library);
    const links = findLinks(scene);
    if (wanted.has('collision')) reports.push(checkCollision(scene, links));
    if (wanted.has('connection')) reports.push(checkConnection(scene, links));
    if (wanted.has('stability') || wanted.has('order')) {
      const stages = findStages(build, scene, links, library);
      if (wanted.has('stability')) reports.push(checkStability(stages, await loadSolver()));
      if (wanted.has('order')) reports.push(checkOrder(stages));
    }
  }
  if (wanted.has('inventory')) {
    if (!inventory) throw new Error('The inventory rule needs a list of the pieces there are');
    const names = { canonical: (id: string) => library.canonical(id), colorName: (code: number) => library.colors.get(code)?.name ?? 'unknown color', partName: (id: string) => library.info(id).name };
    reports.push(checkInventory(parts, inventory, names));
  }
  return { verdict: worst(reports.map((r) => r.verdict)), rules: reports };
}

/** How each piece and sub-assembly of a valid build goes on, for showing it. Plain data. */
export function waysIn(build: Build, library: Library): WayIn[] {
  const scene = new Scene(flattenBuild(build), library);
  return findWaysIn(findStages(build, scene, findLinks(scene), library));
}
