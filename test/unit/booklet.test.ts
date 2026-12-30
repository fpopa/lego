import { describe, expect, it } from 'vitest';
import { bookletPages, piecesOn } from '../../src/app/booklet.ts';
import { flattenBuild, parseBuild, type Build } from '../../src/format/build.ts';

const brick = (id: string, part = '3001', color = 4) => ({ id, part, color, position: [0, 0, 0] });
const put = (id: string, assembly: string) => ({ id, assembly, position: [100, 0, 0] });

function build(steps: unknown, assemblies?: unknown): Build {
  const parsed = parseBuild({ format: 'brick-build', version: 1, title: 'Test', description: '', steps, ...(assemblies ? { assemblies } : {}) });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.build;
}

/** A cart: the second step puts on two axles, and each axle has two wheels. */
const cart = build(
  [{ title: 'Base', add: [brick('base')] }, { note: 'Both ways round.', add: [put('front', 'axle'), brick('seat', '3003'), put('rear', 'axle')] }],
  {
    axle: { title: 'Axle', steps: [{ add: [brick('rod', '3004', 0)] }, { add: [put('left', 'wheel'), put('right', 'wheel')] }] },
    wheel: { title: 'Wheel', steps: [{ add: [brick('rim', '6141', 15), brick('tire', '6141', 0)] }] },
  },
);
const short = (b: Build) => bookletPages(b).map((p) => `${p.assembly?.id ?? 'build'} ${p.step + 1}/${p.steps}`);

describe('bookletPages', () => {
  it('puts a sub-assembly right before the step that needs it, once for all its copies', () => {
    expect(short(cart)).toEqual(['build 1/2', 'axle 1/2', 'wheel 1/1', 'axle 2/2', 'build 2/2']);
  });

  it('says how many copies to build, also of assemblies inside assemblies', () => {
    expect(bookletPages(cart).map((p) => p.assembly?.copies)).toEqual([undefined, 2, 4, 2, undefined]);
  });

  it('builds an assembly again when a later step needs another one', () => {
    const twice = build([{ add: [put('a', 'x')] }, { add: [put('b', 'x')] }], { x: { title: 'X', steps: [{ add: [brick('p')] }] } });
    expect(short(twice)).toEqual(['x 1/1', 'build 1/2', 'x 1/1', 'build 2/2']);
    // Each is a new thing on the table.
    expect(bookletPages(twice).map((p) => p.scene)).toEqual([1, 0, 2, 0]);
  });

  it('counts equal pieces together, and by color', () => {
    const [page] = bookletPages(build([{ add: [brick('a'), brick('b', '3001', 1), brick('c')] }]));
    expect(page!.items).toEqual([{ part: '3001', color: 4, count: 2 }, { part: '3001', color: 1, count: 1 }]);
  });

  it('keeps a piece apart that looks different from its picture', () => {
    const yours = { part: 'torso-pr1', look: 'a rain coat' };
    const [page] = bookletPages(build([{ add: [brick('a'), { ...brick('b'), yours }] }]));
    expect(page!.items).toEqual([{ part: '3001', color: 4, count: 1 }, { part: '3001', color: 4, yours, count: 1 }]);
  });

  it('lists, over all pages, exactly the pieces of the build', () => {
    const counts = new Map<string, number>();
    for (const item of bookletPages(cart).flatMap((p) => p.items)) {
      if ('part' in item) counts.set(`${item.part} ${item.color}`, (counts.get(`${item.part} ${item.color}`) ?? 0) + item.count);
    }
    const real = new Map<string, number>();
    for (const p of flattenBuild(cart)) real.set(`${p.part} ${p.color}`, (real.get(`${p.part} ${p.color}`) ?? 0) + 1);
    expect(counts).toEqual(real);
  });

  it('keeps titles and notes', () => {
    const pages = bookletPages(cart);
    expect([pages[0]!.title, pages.at(-1)!.note]).toEqual(['Base', 'Both ways round.']);
  });
});

describe('piecesOn', () => {
  const pages = bookletPages(cart);
  const on = (i: number) => {
    const { pieces, isNew } = piecesOn(cart, pages[i]!);
    return pieces.map((p) => `${p.path}${isNew(p) ? ' new' : ''}`);
  };

  it('shows what is there and what is new, with a placed assembly new as a whole', () => {
    expect(on(0)).toEqual(['base new']);
    expect(on(4)).toEqual(['base', ...['front/rod', 'front/left/rim', 'front/left/tire', 'front/right/rim', 'front/right/tire', 'seat', 'rear/rod', 'rear/left/rim', 'rear/left/tire', 'rear/right/rim', 'rear/right/tire'].map((p) => `${p} new`)]);
  });

  it('shows a sub-assembly by itself, in its own frame', () => {
    expect(on(3)).toEqual(['rod', 'left/rim new', 'left/tire new', 'right/rim new', 'right/tire new']);
    // On the build it is moved by 100; here it is not.
    expect(piecesOn(cart, pages[1]!).pieces[0]!.position).toEqual([0, 0, 0]);
  });
});
