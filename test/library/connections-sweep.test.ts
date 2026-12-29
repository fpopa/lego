import { expect, it } from 'vitest';
import { openLibrary } from '../../src/data/folder.ts';
import { isRotation } from '../../src/transform.ts';
import { sampleParts } from './sample.ts';

it('reads the connections of parts from all over the library', () => {
  const library = openLibrary();
  const ids = sampleParts(10);
  let described = 0;
  const wrong: string[] = [];
  for (const id of ids) {
    const connections = library.connections(id);
    if (connections.length > 0) described++;
    if (connections.some((c) => !isRotation(c.rotation, 1e-2) || c.position.some(Number.isNaN))) wrong.push(id);
  }
  expect(wrong).toEqual([]);
  expect(described / ids.length).toBeGreaterThan(0.7);
});
