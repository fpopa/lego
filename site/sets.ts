/** The sets on the page. The owner named the later ones when the first builds were done. */
import { SETS } from '../designs/sets.ts';
import type { MySet } from '../src/home/my-sets.ts';

/** What the first builds were designed for. */
export const FIRST: readonly MySet[] = SETS.map(({ set, count }) => ({ set, boxes: count }));

export const LATER: readonly MySet[] = ['60447', '11198', '10698', '60491', '31010'].map((n) => ({ set: `${n}-1`, boxes: 1 }));
