import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { takePictures } from '../../src/headless/chrome.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { flattenBuild, parseBuild } from '../../src/format/build.ts';
import { decodeModel, encodeModel, renderModel } from '../../src/render/model.ts';
import { VIEWS } from '../../src/render/views.ts';

const parsed = parseBuild(JSON.parse(readFileSync(join(import.meta.dirname, '../../examples/cottage.json'), 'utf8')));
if (!parsed.ok) throw new Error('examples/cottage.json is not valid');
const model = renderModel(flattenBuild(parsed.build), openLibrary());

it('sends a model to the browser unchanged', () => {
  const back = decodeModel(encodeModel(model));
  expect(back.pieces).toEqual(model.pieces);
  expect(back.parts['3937']!.triangles).toEqual(Float32Array.from(model.parts['3937']!.triangles));
  expect(back.parts['3937']!.edgeColors).toEqual(model.parts['3937']!.edgeColors);
});

// Needs Chrome. takePictures fails when a shader does not compile, which is what this guards.
it('takes pictures in Chrome, a different one from each side', async () => {
  const shots = [{ view: VIEWS.front }, { view: VIEWS.top }];
  const pictures = await takePictures(model, { shots, width: 160, height: 120, samples: 4 });
  expect(pictures).toHaveLength(2);
  for (const png of pictures) {
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    // An empty backdrop of this size compresses to far less.
    expect(png.length).toBeGreaterThan(10_000);
  }
  expect(pictures[0]!.equals(pictures[1]!)).toBe(false);
});
