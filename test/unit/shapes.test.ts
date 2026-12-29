import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openShapes, SHAPE_CODE } from '../../src/data/shapes.ts';
import { fakeLibrary } from './fake-library.ts';

const SOURCE = resolve(import.meta.dirname, '../../src');
let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'lego-shapes-'));
  writeFileSync(join(folder, 'manifest.json'), '{"release": 1}');
});
afterEach(() => rmSync(folder, { recursive: true }));

const triangle = (size: number) => fakeLibrary({ 'a.dat': `0 A\n0 BFC CERTIFY CCW\n3 16 0 0 0 ${size} 0 0 0 0 ${size}\n2 24 0 0 0 ${size} 0 0` });
const versions = (): string[] => readdirSync(join(folder, 'shapes'));

it('gives the same shape from disk as when it was worked out', () => {
  const first = openShapes(triangle(10), folder)('a');
  // Another shape in the library shows where the answer comes from.
  expect(openShapes(triangle(99), folder)('a')).toEqual(first);
  expect(first.bounds.max).toEqual([10, 0, 10]);
  expect(first.edges).toEqual(Float32Array.of(0, 0, 0, 10, 0, 0));
});

it('works shapes out again after a new download', () => {
  openShapes(triangle(10), folder)('a');
  writeFileSync(join(folder, 'manifest.json'), '{"release": 2}');
  expect(openShapes(triangle(99), folder)('a').bounds.max).toEqual([99, 0, 99]);
  expect(versions()).toHaveLength(2);
});

it('deletes versions that nobody has used for long', () => {
  openShapes(triangle(10), folder);
  const [old] = versions();
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  utimesSync(join(folder, 'shapes', old!), monthAgo, monthAgo);
  writeFileSync(join(folder, 'manifest.json'), '{"release": 2}');
  openShapes(triangle(10), folder);
  expect(versions()).toHaveLength(1);
  expect(versions()).not.toContain(old);
});

it('starts over when any of the code behind a shape changes', () => {
  const found = new Set<string>();
  const visit = (file: string): void => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/^import (?!type )[^;]*?from '(\.[^']+)'/gm)) visit(resolve(dirname(file), from!));
  };
  visit(join(SOURCE, 'render/model.ts'));
  visit(join(SOURCE, 'ldraw/library.ts'));
  expect([...found].map((f) => relative(SOURCE, f)).sort()).toEqual([...SHAPE_CODE].sort());
});
