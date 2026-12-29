/** Sorts parts into the kinds a designer thinks in, by Rebrickable's part categories. */

export const KINDS = [
  'bricks', 'plates', 'tiles', 'slopes', 'round', 'wheels', 'windows', 'technic', 'minifigure', 'special', 'other',
] as const;
export type Kind = (typeof KINDS)[number];

/** Category ids. A category that is not here is `special`. `other` does not fit with normal bricks. */
const CATEGORIES: Partial<Record<Kind, readonly number[]>> = {
  bricks: [11],
  plates: [1, 9, 14, 49],
  tiles: [15, 19],
  slopes: [3, 6, 37],
  round: [20, 21, 67],
  wheels: [29],
  windows: [16, 47],
  technic: [8, 12, 22, 25, 26, 40, 46, 51, 52, 53, 54, 55],
  minifigure: [13, 27, 59, 60, 61, 62, 63, 64, 65, 70, 71, 72, 73],
  other: [4, 17, 42, 43, 48, 50, 57, 58, 66, 77, 78],
};

const BY_CATEGORY = new Map(KINDS.flatMap((kind) => (CATEGORIES[kind] ?? []).map((id) => [id, kind] as const)));

export const STICKERS = 58;

export function kindOf(category: number): Kind {
  return BY_CATEGORY.get(category) ?? 'special';
}
