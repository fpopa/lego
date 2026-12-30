import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { launchChrome, takePictures } from '../../src/headless/chrome.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { flattenBuild, parseBuild } from '../../src/format/build.ts';
import { pack, renderModel, unpack, type RenderModel } from '../../src/render/model.ts';
import { VIEWS } from '../../src/render/views.ts';

const library = openLibrary();
function example(name: string) {
  const parsed = parseBuild(JSON.parse(readFileSync(join(import.meta.dirname, '../../examples', name), 'utf8')));
  if (!parsed.ok) throw new Error(`examples/${name} is not valid`);
  return renderModel(flattenBuild(parsed.build), library);
}
const model = example('cottage.json');

it('sends a model to the browser unchanged', () => {
  const back = unpack(pack(model).buffer as ArrayBuffer) as RenderModel;
  expect(back).toEqual(model);
});

// Solid parts alone take another way through the studio than with transparent ones among them.
it('draws a build with nothing transparent', async () => {
  const solid = example('gate.json');
  const pieces = solid.pieces.filter((p) => library.colors.get(p.color)!.opacity === 1);
  expect(pieces.length).toBeLessThan(solid.pieces.length);
  const [png] = await takePictures({ ...solid, pieces }, { shots: [{ view: VIEWS.hero }], width: 160, height: 120, samples: 4 });
  expect(png!.length).toBeGreaterThan(8_000);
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

// The pages of the app put pictures straight on their background: an edge that shows would be a frame.
it('ends in exactly the color of the page, also with the shadows of transparent parts', async () => {
  const [width, height] = [160, 120];
  const shot = (page?: string) => takePictures(example('transparent.json'), { shots: [{ view: VIEWS.hero }], width, height, samples: 6, ...(page && { page }) });
  const [[onPage], [inStudio]] = [await shot('#7cc0c4'), await shot()];
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const edges = (png: Buffer): Promise<string[]> =>
      page.evaluate(async (base64) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
        context.drawImage(image, 0, 0);
        const seen = new Set<string>();
        for (const [x, y, w, h] of [[0, 0, image.width, 1], [0, image.height - 1, image.width, 1], [0, 0, 1, image.height], [image.width - 1, 0, 1, image.height]] as const) {
          const { data } = context.getImageData(x, y, w, h);
          for (let i = 0; i < data.length; i += 4) seen.add([data[i], data[i + 1], data[i + 2]].join());
        }
        return [...seen];
      }, png.toString('base64'));
    expect(await edges(onPage!)).toEqual(['124,192,196']);
    expect((await edges(inStudio!)).length).toBeGreaterThan(1);
  } finally {
    await browser.close();
  }
});

// Chrome closes on a message of more than about 100 MB, and in base64 this would be one.
it('draws more than fits in one message to Chrome', async () => {
  const [name, shape] = Object.entries(model.parts)[0]!;
  const parts = { ...model.parts, [`${name} again`]: { ...shape, edges: new Float32Array(6 * 3_600_000) } };
  expect(pack({ ...model, parts }).length * (4 / 3)).toBeGreaterThan(110e6);
  const request = { shots: [{ view: VIEWS.hero }], width: 160, height: 120, samples: 4 };
  const [[large], [plain]] = [await takePictures({ ...model, parts }, request), await takePictures(model, request)];
  expect(large!.equals(plain!)).toBe(true);
});
