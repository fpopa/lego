/** The pages of an instruction booklet, worked out from a build. No drawing here. */
import type { Build, Placement, Step, Yours } from '../format/build.ts';
import { flattenBuild, isAssembly, type PlacedPart } from '../format/flatten.ts';

/** What one page puts on, for the parts box: a part in one color, or a finished sub-assembly. */
export type Item = ({ readonly part: string; readonly color: number; readonly yours?: Yours } | { readonly assembly: string }) & {
  /** For all copies that the page is about. */
  readonly count: number;
};

export interface Page {
  /** Undefined on the pages of the build itself. */
  readonly assembly?: {
    readonly id: string;
    readonly title: string;
    /** How many of it to build before going on. */
    readonly copies: number;
  };
  /** Place among the steps of the build, or of the assembly: from 0, and how many there are. */
  readonly step: number;
  readonly steps: number;
  readonly title?: string;
  readonly note?: string;
  readonly items: readonly Item[];
  /**
   * Pages with the same number show the same thing growing, so the camera can stay where it is.
   * Every time an assembly is built it gets a number of its own.
   */
  readonly scene: number;
}

/**
 * One page per step. The steps of a sub-assembly come right before the step that puts it on, once
 * for all copies which that step needs.
 */
export function bookletPages(build: Build): Page[] {
  const pages: Page[] = [];
  let scenes = 0;
  const visit = (steps: readonly Step[], copies: number, assembly?: Page['assembly']): void => {
    const scene = scenes++;
    steps.forEach((s, step) => {
      for (const [id, count] of assembliesIn(s)) {
        const { title, steps: own } = build.assemblies![id]!;
        visit(own, copies * count, { id, title, copies: copies * count });
      }
      pages.push({
        ...(assembly && { assembly }),
        step,
        steps: steps.length,
        ...(s.title !== undefined && { title: s.title }),
        ...(s.note !== undefined && { note: s.note }),
        items: itemsOf(s.add, copies),
        scene,
      });
    });
  };
  visit(build.steps, 1);
  return pages;
}

/** What has been built when the page is done, and which of it the page put on. */
export function piecesOn(build: Build, page: Page): { pieces: PlacedPart[]; isNew: (piece: PlacedPart) => boolean } {
  const steps = page.assembly ? build.assemblies![page.assembly.id]!.steps : build.steps;
  return {
    pieces: flattenBuild(build, steps.slice(0, page.step + 1)),
    isNew: (piece) => piece.steps[0] === page.step,
  };
}

function assembliesIn(step: Step): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of step.add) if (isAssembly(p)) counts.set(p.assembly, (counts.get(p.assembly) ?? 0) + 1);
  return counts;
}

function itemsOf(add: readonly Placement[], copies: number): Item[] {
  const items = new Map<string, Item>();
  for (const p of add) {
    const key = isAssembly(p) ? `assembly ${p.assembly}` : `${p.part} ${p.color} ${p.yours?.part ?? ''}`;
    const count = (items.get(key)?.count ?? 0) + copies;
    items.set(key, isAssembly(p) ? { assembly: p.assembly, count } : { part: p.part, color: p.color, ...(p.yours && { yours: p.yours }), count });
  }
  return [...items.values()];
}
