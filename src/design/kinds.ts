/** Plain parts that come in many lengths, the largest first. `long` and `deep` count studs. */
export interface Kind {
  readonly part: string;
  readonly long: number;
  readonly deep: number;
}
export const BRICKS: readonly Kind[] = [
  { part: '2456', long: 6, deep: 2 }, { part: '3001', long: 4, deep: 2 }, { part: '3002', long: 3, deep: 2 },
  { part: '3003', long: 2, deep: 2 }, { part: '3009', long: 6, deep: 1 }, { part: '3010', long: 4, deep: 1 },
  { part: '3622', long: 3, deep: 1 }, { part: '3004', long: 2, deep: 1 }, { part: '3065', long: 2, deep: 1 },
  { part: '3005', long: 1, deep: 1 },
];
export const PLATES: readonly Kind[] = [
  { part: '3035', long: 8, deep: 4 }, { part: '3032', long: 6, deep: 4 }, { part: '3031', long: 4, deep: 4 },
  { part: '3034', long: 8, deep: 2 }, { part: '3795', long: 6, deep: 2 }, { part: '3020', long: 4, deep: 2 },
  { part: '3021', long: 3, deep: 2 }, { part: '3022', long: 2, deep: 2 }, { part: '3460', long: 8, deep: 1 },
  { part: '3666', long: 6, deep: 1 }, { part: '3710', long: 4, deep: 1 }, { part: '3623', long: 3, deep: 1 },
  { part: '3023b', long: 2, deep: 1 }, { part: '3024', long: 1, deep: 1 },
];
export const TILES: readonly Kind[] = [
  { part: '87079', long: 4, deep: 2 }, { part: '3068b', long: 2, deep: 2 }, { part: '4162', long: 8, deep: 1 },
  { part: '6636', long: 6, deep: 1 }, { part: '2431', long: 4, deep: 1 }, { part: '63864', long: 3, deep: 1 },
  { part: '3069b', long: 2, deep: 1 }, { part: '3070b', long: 1, deep: 1 },
];
