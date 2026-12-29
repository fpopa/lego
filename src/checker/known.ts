/**
 * Pairs of parts that LDraw draws into each other although the real ones fit. Only these exact
 * parts, and only up to this much: everything else is held to the general tolerance.
 */
export interface KnownOverlap {
  readonly parts: readonly [ReadonlySet<string>, ReadonlySet<string>];
  /** The thickest overlap, LDU, that is explained by it. */
  readonly upTo: number;
  readonly why: string;
  /** The overlap is how the two are joined. */
  readonly joins?: boolean;
}

const HEADS = new Set(['3626', '3626a', '3626b', '3626c']);
const HOSE = new Set(['754', '755', '756']);

const KNOWN: readonly KnownOverlap[] = [
  {
    parts: [new Set(['3838']), HEADS],
    upTo: 1,
    why: 'air tanks hang around the neck and lift the head a little; LDraw draws the head as if they were not there',
  },
  {
    parts: [HOSE, HOSE],
    upTo: 3,
    why: 'these are links of one bent hose, which LDraw draws as stiff pieces that run into each other at the bends',
    joins: true,
  },
];

/** A print has the shape of the part without it: 3626bp01 is a 3626b. */
function unprinted(part: string): string {
  return part.replace(/(?<=\d[a-z]?)p[a-z0-9]+$/, '');
}

export function knownOverlap(a: string, b: string): KnownOverlap | undefined {
  const [p, q] = [unprinted(a), unprinted(b)];
  return KNOWN.find(({ parts: [x, y] }) => (x.has(p) && y.has(q)) || (x.has(q) && y.has(p)));
}
