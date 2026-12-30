import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CHECK_CODE, openMemory } from '../../src/data/memory.ts';

const SOURCE = resolve(import.meta.dirname, '../../src');
let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'lego-checks-'));
  writeFileSync(join(folder, 'manifest.json'), '{"release": 1}');
});
afterEach(() => rmSync(folder, { recursive: true }));

const files = (): string[] => readdirSync(join(folder, 'checks'));
function keep(path: string): void {
  const { memory, save } = openMemory(path, folder);
  memory.blocks.set('a', false);
  memory.overlaps.set('b', null);
  save();
}

it('gives back what it kept for the same build file, and nothing for another', () => {
  keep('one.json');
  const { memory } = openMemory('one.json', folder);
  expect([...memory.blocks]).toEqual([['a', false]]);
  expect([...memory.overlaps]).toEqual([['b', null]]);
  expect(openMemory('two.json', folder).memory.blocks.size).toBe(0);
});

it('starts over after a new download, and when the file is damaged', () => {
  keep('one.json');
  writeFileSync(join(folder, 'manifest.json'), '{"release": 2}');
  expect(openMemory('one.json', folder).memory.blocks.size).toBe(0);
  keep('one.json');
  writeFileSync(join(folder, 'checks', files()[0]!), '{"version": "');
  expect(openMemory('one.json', folder).memory.blocks.size).toBe(0);
});

it('deletes what nobody has used for a long time', () => {
  keep('one.json');
  utimesSync(join(folder, 'checks', files()[0]!), new Date(0), new Date(0));
  openMemory('two.json', folder);
  expect(files()).toEqual([]);
});

it('starts over when any code that the checker runs has changed', () => {
  const found = new Set<string>();
  const visit = (file: string): void => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) visit(resolve(dirname(file), name!));
  };
  visit(join(SOURCE, 'checker/check.ts'));
  const outside = [...found].map((f) => relative(SOURCE, f)).filter((f) => !CHECK_CODE.some((c) => f === c || f.startsWith(`${c}/`)));
  expect(outside).toEqual([]);
});
