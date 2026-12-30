import { expect, test } from 'vitest';
import { openLibrary } from '../../src/data/folder.ts';
import { Builder } from '../../src/design/builder.ts';
import { Stock } from '../../src/design/stock.ts';
import { flattenBuild } from '../../src/format/build.ts';
import { lookAt, type Measure } from '../../src/look/measures.ts';
import { drawMarks } from '../../src/look/picture.ts';
import { facing, look, Model, NOTHING } from '../../src/look/view.ts';

const library = openLibrary();
const [RED, WHITE] = [4, 15];

function model(make: (b: Builder) => void): Model {
  const lines = ['3001', '3003', '3004', '3010', '3020', '3035', '3068b', '3069b'].flatMap((part) => [RED, WHITE].map((color) => ({ part, color, count: 99 })));
  const b = new Builder(library, new Stock(lines));
  make(b);
  return new Model(flattenBuild(b.build('Test', 'Test')), library);
}

function measure(m: Model, name: Measure['name']): Measure {
  return lookAt(m).measures.find((x) => x.name === name)!;
}

/** Bricks of 1 x 4 side by side, one course on the other. */
function wall(b: Builder, courses: number): void {
  for (let i = 0; i < courses; i++) for (const x of [0, 4]) b.put('3010', RED, x, 0, { level: i * 3 });
}

test('a side shows the nearest piece, where it is, and which way its face looks', () => {
  const m = model((b) => {
    b.put('3001', RED, 0, 0, { level: 0 });
    b.put('3001', WHITE, 0, 4, { level: 0 });
  });
  const seen = look(m, { azimuth: 0, elevation: 0 });
  const middle = seen.piece.findIndex((p, i) => p === 0 && m.shapes[0]!.studs[seen.face[i]!]! === NOTHING && facing(m, 0, seen.face[i]!)[2] < -0.99);
  expect(middle).toBeGreaterThan(0);
  const min = m.pieces[0]!.position[2] + m.shapes[0]!.min[2];
  expect(seen.at(middle)[2]).toBeCloseTo(min, 3);
  // From the front the red brick hides all of the white one but what perspective shows past its edges.
  const count = (n: number): number => seen.piece.filter((p) => p === n).length;
  expect(count(1)).toBeLessThan(count(0) * 0.1);
});

test('a plain wall is measured in studs squared, over the joints of its bricks', () => {
  const [first] = measure(model((b) => wall(b, 5)), 'walls').spots;
  // Eight studs wide and five bricks of 24 LDU high.
  expect(first!.size).toBeGreaterThan(8 * 6 * 0.95);
  expect(first!.size).toBeLessThan(8 * 6 * 1.05);
  expect(first).toMatchObject({ note: 'Red' });
  expect(first!.pieces).toHaveLength(10);
  expect(measure(model((b) => wall(b, 1)), 'walls').spots).toEqual([]);
});

test('a narrow gap in a wall is found with the pieces beside it, and a closed wall has none', () => {
  expect(measure(model((b) => wall(b, 3)), 'gaps').spots).toEqual([]);

  // A brick high: that is a window.
  const opening = model((b) => {
    wall(b, 1);
    for (const x of [0, 6]) b.put('3004', RED, x, 0, { level: 3 });
    for (const x of [0, 4]) b.put('3010', RED, x, 0, { level: 6 });
  });
  expect(measure(opening, 'gaps').spots).toEqual([]);

  // Between tiles and the plate that hangs over them, 8 LDU high and two studs deep.
  const slot = model((b) => {
    b.put('3035', RED, 0, 0, { level: 0 });
    for (const x of [0, 2, 4, 6]) b.put('3068b', RED, x, 0, { level: 1 });
    for (const level of [1, 2]) for (const x of [0, 4]) b.put('3020', RED, x, 2, { level });
    b.put('3035', RED, 0, 0, { level: 3 });
  });
  const [found] = measure(slot, 'gaps').spots;
  expect(found!.size).toBeGreaterThan(140);
  expect(found!.pieces).toContain(9);
  expect(found!.marks.has('front')).toBe(true);
});

test('bare studs are counted by face and color, and covered ones are not', () => {
  const m = model((b) => {
    b.put('3035', RED, 0, 0, { level: 0 });
    b.put('3068b', WHITE, 0, 0);
    b.put('3068b', WHITE, 2, 0);
  });
  const { spots } = measure(m, 'studs');
  expect(spots.map((s) => [s.size, s.note])).toEqual([[24, 'Red']]);
});

test('the picture has the sides with marks, and there is none without', () => {
  const m = model((b) => wall(b, 5));
  const { sides, measures } = lookAt(m);
  const walls = measures.find((x) => x.name === 'walls')!;
  const picture = drawMarks(sides, walls, library)!;
  expect(picture.rgb).toHaveLength(picture.width * picture.height * 3);
  let marked = 0;
  for (let i = 0; i < picture.rgb.length; i += 3) if (picture.rgb[i] === 230 && picture.rgb[i + 1] === 0) marked++;
  expect(marked).toBeGreaterThan(1000);
  expect(drawMarks(sides, { spots: [] }, library)).toBeUndefined();
});
