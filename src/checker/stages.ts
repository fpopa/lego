/** The building order as the rules on stability and order see it: lists of steps, each built in a place of its own. */
import { flattenBuild, isAssembly, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { findLinks, type Link } from './connection.ts';
import type { Memory } from './memory.ts';
import { Scene, type Piece } from './scene.ts';

/** What goes on in one move: a part, or a sub-assembly with all its pieces. */
export interface Item {
  /** Path in the build. */
  readonly path: string;
  readonly step: number;
  readonly pieces: readonly Piece[];
}

/** The build itself, or one of its assemblies, which is built on its own before it is put on. */
export interface Stages {
  /** Undefined for the build itself. */
  readonly assembly?: string;
  /** In the assembly's own frame; the paths are those of its first copy in the build. */
  readonly scene: Scene;
  readonly links: readonly Link[];
  readonly steps: readonly (readonly Item[])[];
}

/** `scene` is the whole build's, with its links. Assemblies come first, inner ones before outer ones. */
export function findStages(build: Build, scene: Scene, links: readonly Link[], library: Library, memory: Memory): Stages[] {
  const out: Stages[] = [];
  const done = new Set<string>();
  const visit = (steps: Build['steps'], prefix: string, assembly?: string): void => {
    for (const p of steps.flatMap((s) => s.add)) {
      if (!isAssembly(p) || done.has(p.assembly)) continue;
      done.add(p.assembly);
      visit(build.assemblies![p.assembly]!.steps, `${prefix}${p.id}/`, p.assembly);
    }
    if (assembly === undefined) {
      out.push({ scene, links, steps: group(steps, scene.pieces, prefix) });
      return;
    }
    const parts = flattenBuild({ ...build, steps }).map((p) => ({ ...p, path: prefix + p.path }));
    const own = new Scene(parts, library, memory);
    out.push({ assembly, scene: own, links: findLinks(own), steps: group(steps, own.pieces, prefix) });
  };
  visit(build.steps, '');
  return out;
}

function group(steps: Build['steps'], pieces: readonly Piece[], prefix: string): Item[][] {
  const owners = Map.groupBy(pieces, (p) => p.path.slice(prefix.length).split('/', 1)[0]!);
  return steps.map((s, step) => s.add.map((p) => ({ path: prefix + p.id, step, pieces: owners.get(p.id)! })));
}

/** "Step 3", or "Assembly "pillar", step 3": counted from 1, as people do. */
export function stepName({ assembly }: Stages, step: number): string {
  return assembly === undefined ? `Step ${step + 1}` : `Assembly "${assembly}", step ${step + 1}`;
}
