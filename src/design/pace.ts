/**
 * Splits big steps into small ones, from the bottom up, so that each piece joins what is there.
 * The checker has the last word on whether each step stands and each piece can be put on.
 */
import { findLinks } from '../checker/connection.ts';
import type { Memory } from '../checker/memory.ts';
import { Scene } from '../checker/scene.ts';
import { flattenBuild, type Build, type Placement, type Step } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import type { Vec3 } from '../transform.ts';

/** By the title of a step: how far along a line a place is. */
export type Along = Readonly<Record<string, (at: Vec3) => number>>;

export function pace(build: Build, library: Library, most: number, along: Along = {}, memory?: Memory): Build {
  const split = (steps: readonly Step[]): Step[] => splitSteps({ ...build, steps: [...steps] }, library, most, along, memory);
  return {
    ...build,
    steps: split(build.steps),
    ...(build.assemblies && {
      assemblies: Object.fromEntries(Object.entries(build.assemblies).map(([k, a]) => [k, { ...a, steps: split(a.steps) }])),
    }),
  };
}

function splitSteps(build: Build, library: Library, most: number, along: Along, memory?: Memory): Step[] {
  const owner = (path: string): string => path.split('/', 1)[0]!;
  const scene = new Scene(flattenBuild(build), library, memory);
  const joined = new Map<string, Set<string>>();
  for (const { a, b } of findLinks(scene)) {
    const [p, q] = [owner(a.path), owner(b.path)];
    if (p === q) continue;
    joined.set(p, (joined.get(p) ?? new Set()).add(q));
    joined.set(q, (joined.get(q) ?? new Set()).add(p));
  }
  /** How low a piece reaches: `y` grows downward. */
  const low = new Map<string, number>();
  for (const p of scene.pieces) low.set(owner(p.path), Math.max(low.get(owner(p.path)) ?? -Infinity, p.box.max[1]));
  const there = new Set<string>();
  const out: Step[] = [];
  for (const step of build.steps) {
    const line = along[step.title ?? ''];
    if (line) {
      const add = inTurn(step.add, line, (p) => step.add.filter((q) => joined.get(p.id)?.has(q.id) && low.get(q.id)! > low.get(p.id)! + 4));
      for (const p of add) there.add(p.id);
      for (let i = 0; i < add.length; i += most) {
        const end = add.length - i <= most + 2 ? add.length : i + most;
        out.push({ ...step, add: add.slice(i, end) });
        if (end === add.length) break;
      }
      continue;
    }
    const wait = step.add.map((p, i) => ({ p, i })).sort((a, b) => Math.round(low.get(b.p.id)! - low.get(a.p.id)!) || a.i - b.i).map((w) => w.p);
    while (wait.length > 0) {
      const add: Placement[] = [];
      const level = (): number => Math.round(low.get(add[0]!.id)!);
      // A piece or two left over go along, rather than get a step of their own.
      const room = wait.length <= most + 2 ? most + 2 : most;
      while (wait.length > 0 && add.length < room) {
        // The lowest that joins something; else the lowest, which then lies on the table.
        let next = wait.findIndex((p) => [...(joined.get(p.id) ?? [])].some((q) => there.has(q)));
        if (next < 0) next = 0;
        // A new layer starts a new step, unless this one has hardly begun.
        if (add.length >= most / 2 && wait.length > 2 && Math.abs(low.get(wait[next]!.id)! - level()) > 4) break;
        const [p] = wait.splice(next, 1);
        add.push(p!);
        there.add(p!.id);
      }
      out.push({ ...step, add });
    }
  }
  return out;
}

/** From the start of the line to its end, and each piece after all that it stands on. */
function inTurn(pieces: readonly Placement[], line: (at: Vec3) => number, under: (p: Placement) => readonly Placement[]): Placement[] {
  const out = new Set<Placement>();
  const put = (p: Placement): void => {
    if (out.has(p)) return;
    for (const q of sorted(under(p))) put(q);
    out.add(p);
  };
  const sorted = (all: readonly Placement[]): Placement[] => [...all].sort((p, q) => line(p.position) - line(q.position));
  for (const p of sorted(pieces)) put(p);
  return [...out];
}
