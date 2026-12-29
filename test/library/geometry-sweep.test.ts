import { expect, it } from 'vitest';
import { openLibrary } from '../../src/data/folder.ts';
import { sampleParts } from './sample.ts';

it('loads the shape of parts from all over the library', () => {
  const library = openLibrary();
  const failed = sampleParts(50).filter((id) => {
    const g = library.geometry(id);
    return !g.windingKnown || g.triangles.some(Number.isNaN);
  });
  expect(failed).toEqual([]);
});
