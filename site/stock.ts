/** What sets give, what a build takes from a pile of pieces, and what it leaves. No disk. */
import type { Line } from '../src/catalog/inventory.ts';
import type { PlacedPart } from '../src/format/flatten.ts';
import type { Laid } from '../src/home/layout.ts';
import type { Look, Place } from '../src/home/table.ts';
import type { Library } from '../src/ldraw/library.ts';
import type { Outlines } from './choice.ts';

type Names = Pick<Library, 'canonical'>;
type Needed = Pick<PlacedPart, 'part' | 'color' | 'yours'>;

/** The pieces of a build, each real one that it names under the part that these lines have it as. LDraw may have its print by now. */
export function asHeld<P extends Needed>(pieces: readonly P[], lines: readonly Pick<Line, 'part' | 'color' | 'from'>[], names: Names): P[] {
  const printed = new Map(lines.flatMap(({ part, color, from }) => from.flatMap((s) => (s.plain === undefined ? [] : [[keyOf(s.plain, color, names, s.part), { part, exact: s.match === 'exact' }] as const]))));
  return pieces.map((p) => {
    const held = p.yours && printed.get(keyOf(p.part, p.color, names, p.yours.part));
    if (!held) return p;
    const { yours, ...rest } = p;
    return { ...rest, part: held.part, ...(!held.exact && { yours }) } as P;
  });
}

/** Of each kind in the pile, in its order, how many the build takes. Fails when the pile has too few. */
export function taken(pile: readonly Laid[], build: readonly PlacedPart[], library: Names): number[] {
  const kind = (part: string, color: number): string => `${library.canonical(part) ?? part} ${color}`;
  const need = new Map<string, number>();
  for (const { part, color } of build) need.set(kind(part, color), (need.get(kind(part, color)) ?? 0) + 1);
  const counts = pile.map(({ part, color, count }) => {
    const wanted = need.get(kind(part, color)) ?? 0;
    const takes = Math.min(count, wanted);
    need.set(kind(part, color), wanted - takes);
    return takes;
  });
  const missing = [...need].filter(([, count]) => count > 0);
  if (missing.length > 0) throw new Error(`The pile lacks ${missing.map(([k, count]) => `${count} of ${k}`).join(', ')}`);
  return counts;
}

/** What a build needs, as the checker's inventory rule counts it: exact pieces, and apart from them the real ones that it names. */
export function needsOf(pieces: readonly Needed[], names: Names): Map<string, number> {
  const need = new Map<string, number>();
  for (const { part, color, yours } of pieces) add(need, keyOf(part, color, names, yours?.part), 1);
  return need;
}

/** What a box gives for that. */
export function givesOf(lines: readonly Pick<Line, 'part' | 'color' | 'count' | 'from'>[], names: Names): Map<string, number> {
  const have = new Map<string, number>();
  for (const { part, color, count, from } of lines) {
    if (count > 0) add(have, keyOf(part, color, names), count);
    for (const s of from) if (s.match !== 'exact' && s.count > 0) add(have, keyOf(part, color, names, s.part), s.count);
  }
  return have;
}

function keyOf(part: string, color: number, names: Names, yours?: string): string {
  return [names.canonical(part) ?? part, color, ...(yours === undefined ? [] : [yours])].join(' ');
}

function add(to: Map<string, number>, key: string, n: number): void {
  to.set(key, (to.get(key) ?? 0) + n);
}

/** The outlines of the pieces in the picture of the pile, one by one. Whole pixels do: the picture is seldom shown larger. */
export function outlinesOf(pile: readonly Laid[], places: readonly Place[], { width, height }: Pick<Look, 'width' | 'height'>): Outlines {
  const paths = new Map(places.map(({ part, color, path }) => [`${part} ${color}`, path]));
  const whole = (path: string): string => path.replace(/-?\d+(\.\d+)?/g, (n) => String(Math.round(Number(n))));
  return { width, height, kinds: pile.map(({ part, color }) => (paths.get(`${part} ${color}`) ?? '').split('Z').filter(Boolean).map((o) => `${whole(o)}Z`)) };
}
