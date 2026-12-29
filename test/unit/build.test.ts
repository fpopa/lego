import { describe, expect, it } from 'vitest';
import { checkPieces, flattenBuild, parseBuild, type Build } from '../../src/format/build.ts';

const brick = (id: string, extra: object = {}) => ({ id, part: '3005', color: 4, position: [0, 0, 0], ...extra });
const build = (steps: unknown, assemblies?: unknown) => ({
  format: 'brick-build',
  version: 1,
  title: 'Test',
  description: '',
  steps,
  ...(assemblies !== undefined && { assemblies }),
});

function valid(json: unknown): Build {
  const result = parseBuild(json);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.build;
}

function problems(json: unknown): string[] {
  const result = parseBuild(json);
  return result.ok ? [] : result.problems.map((p) => `${p.path}: ${p.message}`);
}

describe('parseBuild', () => {
  it('accepts a build of one brick', () => {
    expect(problems(build([{ add: [brick('a')] }]))).toEqual([]);
  });

  it('reports every problem, each with its place', () => {
    const found = problems(
      build([
        { add: [brick('a', { color: 16 }), brick('b', { part: '3005.DAT' })] },
        { add: [brick('c', { position: [0, 0] })] },
        { add: [] },
      ]),
    );
    expect(found).toHaveLength(4);
    expect(found[0]).toMatch(/^steps\[0\]\.add\[0\]\.color: .*placeholders/);
    expect(found[1]).toMatch(/^steps\[0\]\.add\[1\]\.part: /);
    expect(found[2]).toMatch(/^steps\[1\]\.add\[0\]\.position/);
    expect(found[3]).toMatch(/^steps\[2\]\.add: a step must add something/);
  });

  it('names unknown keys, so a typo is not silently ignored', () => {
    expect(problems(build([{ add: [brick('a', { rotaton: [1] })] }]))[0]).toMatch(/steps\[0\]\.add\[0\]: .*rotaton/);
  });

  it('wants a placement to be a part or an assembly', () => {
    expect(problems(build([{ add: [{ id: 'a', position: [0, 0, 0] }] }]))).toEqual([
      'steps[0].add[0]: must place a "part" or an "assembly"',
    ]);
  });

  it.each([
    ['mirrored', [-1, 0, 0, 0, 1, 0, 0, 0, 1]],
    ['scaled', [2, 0, 0, 0, 1, 0, 0, 0, 1]],
    ['sheared', [1, 0.5, 0, 0, 1, 0, 0, 0, 1]],
    ['too coarse', [0.71, -0.71, 0, 0.71, 0.71, 0, 0, 0, 1]],
  ])('refuses a rotation that is %s', (_, rotation) => {
    expect(problems(build([{ add: [brick('a', { rotation })] }]))[0]).toMatch(/rotation: must be a pure rotation/);
  });

  it('accepts a rotation of 45 degrees written with 6 decimals', () => {
    const s = 0.707107;
    expect(problems(build([{ add: [brick('a', { rotation: [s, 0, s, 0, 1, 0, -s, 0, s] })] }]))).toEqual([]);
  });

  it('refuses an id used twice in the same list of steps', () => {
    expect(problems(build([{ add: [brick('a')] }, { add: [brick('a')] }]))).toEqual([
      'steps[1].add[0].id: "a" is already used at steps[0].add[0]',
    ]);
  });

  it('refuses assemblies that are missing, unused or inside themselves', () => {
    const use = (id: string, assembly: string) => ({ id, assembly, position: [0, 0, 0] });
    const found = problems(
      build([{ add: [use('x', 'nowhere'), use('y', 'loop')] }], {
        loop: { title: 'Loop', steps: [{ add: [use('z', 'back')] }] },
        back: { title: 'Back', steps: [{ add: [use('z', 'loop')] }] },
        spare: { title: 'Spare', steps: [{ add: [brick('a')] }] },
      }),
    );
    expect(found).toEqual([
      'steps[0].add[0].assembly: there is no assembly "nowhere"',
      'assemblies.loop: contains itself',
      'assemblies.back: contains itself',
      'assemblies.spare: is never placed in the build',
    ]);
  });
});

describe('flattenBuild', () => {
  it('places nested pieces through every level, in building order', () => {
    const quarterTurn = [0, 0, 1, 0, 1, 0, -1, 0, 0]; // x goes to -z
    const flat = flattenBuild(
      valid(
        build(
          [
            { add: [brick('base')] },
            { add: [{ id: 'arm', assembly: 'arm', position: [100, 0, 0], rotation: quarterTurn }, brick('top')] },
          ],
          {
            arm: {
              title: 'Arm',
              steps: [{ add: [brick('a')] }, { add: [{ id: 'hand', assembly: 'hand', position: [20, 0, 0] }] }],
            },
            hand: { title: 'Hand', steps: [{ add: [brick('b', { position: [5, -8, 0], rotation: quarterTurn })] }] },
          },
        ),
      ),
    );
    expect(flat.map((p) => [p.path, p.steps])).toEqual([
      ['base', [0]],
      ['arm/a', [1, 0]],
      ['arm/hand/b', [1, 1, 0]],
      ['top', [1]],
    ]);
    const b = flat[2]!;
    expect(b.position.map((v) => v + 0)).toEqual([100, -8, -25]);
    expect(b.rotation.map((v) => v + 0)).toEqual([-1, 0, 0, 0, 1, 0, 0, 0, -1]);
  });
});

describe('checkPieces', () => {
  it('names parts and colors the library does not have, and renamed parts', () => {
    const catalog = {
      hasPart: (id: string) => id !== 'nope',
      movedTo: (id: string) => (id === 'old' ? 'new' : undefined),
      hasColor: (code: number) => code === 4,
    };
    const b = valid(build([{ add: [brick('a', { part: 'nope' }), brick('b', { part: 'old' }), brick('c', { color: 99 })] }]));
    expect(checkPieces(b, catalog)).toEqual([
      { path: 'steps[0].add[0].part', message: 'LDraw has no part "nope"' },
      { path: 'steps[0].add[1].part', message: 'LDraw renamed part "old" to "new"; use that id' },
      { path: 'steps[0].add[2].color', message: 'LDraw has no color 99' },
    ]);
  });
});
