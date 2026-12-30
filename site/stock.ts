/** What a build takes from a pile of pieces, and what it leaves. No disk. */
import type { Laid } from '../src/home/layout.ts';
import type { Place } from '../src/home/table.ts';
import type { PlacedPart } from '../src/format/flatten.ts';
import type { Library } from '../src/ldraw/library.ts';

/** Of each kind in the pile, in its order, how many the build takes. Fails when the pile has too few. */
export function taken(pile: readonly Laid[], build: readonly PlacedPart[], library: Pick<Library, 'canonical'>): number[] {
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

/** An SVG as large as the picture of the pile, which covers exactly the pieces that a build takes. */
export function coverOf(pile: readonly Laid[], counts: readonly number[], places: readonly Place[], { width, height }: { width: number; height: number }): string {
  const takes = new Map(pile.map(({ part, color }, i) => [`${part} ${color}`, counts[i]!]));
  // One outline for each piece. Whole pixels do: the picture is seldom shown larger.
  const outlines = places.flatMap(({ part, color, path }) => path.split('Z').filter(Boolean).slice(0, takes.get(`${part} ${color}`) ?? 0));
  const d = outlines.map((o) => `${o.replace(/-?\d+(\.\d+)?/g, (n) => String(Math.round(Number(n))))}Z`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path stroke="#000" stroke-width="1.5" d="${d}"/></svg>`;
}
