/** From a valid build to its pieces. Apart from build.ts so that a page which only shows builds does not carry the validator. */
import { compose, IDENTITY, ORIGIN, type Mat3, type Transform, type Vec3 } from '../transform.ts';
import type { AssemblyPlacement, Build, Placement, Step, Yours } from './build.ts';

export function isAssembly(p: Placement): p is AssemblyPlacement {
  return 'assembly' in p;
}

/** One physical piece, placed in the build's own frame. */
export interface PlacedPart extends Transform {
  /** Ids from the build down to the part, joined by "/": "wheel-left/tire". Unique in the build. */
  readonly path: string;
  readonly part: string;
  readonly color: number;
  /** The real piece to take, where it is not quite what is drawn. */
  readonly yours?: Yours;
  /** Step index at each level, outermost first; compare them left to right for the building order. */
  readonly steps: readonly number[];
}

/**
 * Every piece of the build with sub-assemblies resolved, in the order the steps place them. Given
 * other steps, such as those of one assembly, it places only their pieces, in the frame they are in.
 */
export function flattenBuild(build: Build, steps: readonly Step[] = build.steps): PlacedPart[] {
  const out: PlacedPart[] = [];
  const visit = (list: readonly Step[], frame: Transform, path: string, at: readonly number[]): void => {
    list.forEach((s, i) => {
      for (const p of s.add) {
        const own = { position: p.position as Vec3, rotation: (p.rotation as Mat3 | undefined) ?? IDENTITY };
        const placed = compose(frame, own);
        const here = path === '' ? p.id : `${path}/${p.id}`;
        if (isAssembly(p)) {
          const assembly = build.assemblies?.[p.assembly];
          if (!assembly) throw new Error(`No assembly "${p.assembly}": run parseBuild first`);
          visit(assembly.steps, placed, here, [...at, i]);
        } else {
          out.push({ path: here, part: p.part, color: p.color, ...(p.yours && { yours: p.yours }), steps: [...at, i], ...placed });
        }
      }
    });
  };
  visit(steps, ORIGIN, '', []);
  return out;
}
