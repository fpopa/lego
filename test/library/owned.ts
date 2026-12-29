import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';

export const library = openLibrary();

/** Sets to build from. Their parts are the ones whose connections must be right. */
const SETS = [
  ...['11036', '60442', '10713', '60304', '60509', '60205', '11023', '11026', '40904', '11045', '11040', '60455', '11206'],
  '60411',
];

/** Every LDraw part in them. */
export const ownedParts: readonly string[] = [
  ...new Set(
    countPieces(SETS.map((set) => ({ set: `${set}-1`, count: 1 })), openCatalog(), library).lines.map((l) => l.part),
  ),
].sort();
