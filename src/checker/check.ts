/** Checks a build: the one way in. What each rule means, and when not to trust it: docs/checker.md. */
import { flattenBuild, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { checkCollision } from './collision.ts';
import { checkConnection, findLinks } from './connection.ts';
import { worst, type RuleReport, type Verdict } from './report.ts';
import { Scene } from './scene.ts';

export interface CheckReport {
  /** The worst of the rules'. */
  readonly verdict: Verdict;
  readonly rules: readonly RuleReport[];
}

/** The build must have passed `parseBuild` and `checkPieces`. */
export function checkBuild(build: Build, library: Library): CheckReport {
  const scene = new Scene(flattenBuild(build), library);
  const links = findLinks(scene);
  const rules = [checkCollision(scene, links), checkConnection(scene, links)];
  return { verdict: worst(rules.map((r) => r.verdict)), rules };
}
