import { describe, expect, it } from 'vitest';
import { ConnectionReader, type Connection } from '../../src/ldraw/connections.ts';
import { parseLDrawFile } from '../../src/ldraw/file.ts';
import type { OwnConnections } from '../../src/ldraw/own-connections.ts';
import { fakeLibrary } from './fake-library.ts';

const STUD = '0 !LDCAD SNAP_CYL [ID=studC] [gender=M] [caps=one] [secs=R 6 4]';
const use = (file: string, matrix = '1 0 0 0 1 0 0 0 1', at = '0 0 0') => `1 16 ${at} ${matrix} ${file}`;

/** Connections of a part whose official file and shadow are given, with a few files it can use. */
function read(official: string[], shadow: string[], more: Record<string, string> = {}): Connection[] {
  const shadows: Record<string, string> = { 'stud.dat': STUD, 'x.dat': shadow.join('\n'), ...more };
  const files = Object.fromEntries(Object.keys(shadows).map((name) => [name, `0 ${name}`]));
  return fakeLibrary({ ...files, 'x.dat': ['0 X', ...official].join('\n') }, shadows).connections('x');
}

const clean = (v: readonly number[]) => v.map((n) => Math.round(n * 1e6) / 1e6 + 0);
const positions = (cs: readonly Connection[]) => cs.map((c) => clean(c.position));

describe('connections', () => {
  it('inherits a stud from the file that draws it, pointing up', () => {
    const [stud, ...rest] = read([use('stud.dat', undefined, '10 0 -10')], []);
    expect(rest).toEqual([]);
    expect(stud).toMatchObject({
      kind: 'cylinder',
      gender: 'male',
      sections: [{ shape: 'round', radius: 6, length: 4, flexible: false }],
      closed: { start: true, end: false },
      source: 'stud.dat',
    });
    expect([clean(stud!.position), clean(stud!.axis)]).toEqual([[10, 0, -10], [0, -1, 0]]);
  });

  it('closes a hole at its far end by default', () => {
    expect(read([], ['0 !LDCAD SNAP_CYL [gender=F] [secs=S 6 4]'])[0]).toMatchObject({ closed: { start: false, end: true } });
  });

  it('drops a stud that is stretched to draw something else', () => {
    expect(read([use('stud.dat', '2 0 0 0 1 0 0 0 1')], [])).toEqual([]);
    expect(read([use('stud.dat', '1 0 0 0 3 0 0 0 1')], [])).toEqual([]);
  });

  it('lengthens a shape that allows it', () => {
    const axle = { 'axle.dat': '0 !LDCAD SNAP_CYL [secs=A 6 1] [scale=YOnly]' };
    expect(read([use('axle.dat', '1 0 0 0 40 0 0 0 1')], [], axle)[0]).toMatchObject({ sections: [{ shape: 'axle', radius: 6, length: 40 }] });
    expect(read([use('axle.dat', '2 0 0 0 40 0 0 0 2')], [], axle)).toEqual([]);
  });

  it('keeps a true rotation when the file is mirrored', () => {
    const [stud] = read([use('stud.dat', '1 0 0 0 -1 0 0 0 1')], []);
    expect(clean(stud!.axis)).toEqual([0, 1, 0]);
    expect(clean(stud!.rotation)).toEqual([-1, 0, 0, 0, -1, 0, 0, 0, 1]);
  });

  it('drops mirrored shapes that say so, and generic ones that are not round', () => {
    const mirrored = (line: string) => read([use('y.dat', '-1 0 0 0 1 0 0 0 1')], [], { 'y.dat': line });
    expect(mirrored('0 !LDCAD SNAP_CYL [secs=R 6 4] [mirror=none]')).toEqual([]);
    expect(mirrored('0 !LDCAD SNAP_GEN [bounding=box 1 2 3]')).toEqual([]);
    expect(mirrored('0 !LDCAD SNAP_GEN [bounding=sph 8] [placement=free] [match=size]')[0]).toMatchObject({
      bounding: { shape: 'sphere', radius: 8 },
      free: true,
      matchSize: true,
    });
  });

  it('clears all inherited shapes, or those with one id', () => {
    const inherited = [use('stud.dat'), use('hole.dat')];
    const more = { 'hole.dat': '0 !LDCAD SNAP_CYL [id=hole] [gender=F] [secs=R 6 8]' };
    expect(read(inherited, ['0 !LDCAD SNAP_CLEAR'], more)).toEqual([]);
    expect(read(inherited, ['0 !LDCAD SNAP_CLEAR [ID=hole]'], more).map((c) => c.source)).toEqual(['stud.dat']);
  });

  it('spreads a grid, centered or not, in the shape\'s own frame', () => {
    const hole = '0 !LDCAD SNAP_CYL [gender=F] [secs=R 6 4]';
    expect(positions(read([], [`${hole} [pos=0 8 0] [grid=C 2 C 2 20 40]`]))).toEqual([
      [-10, 8, -20],
      [-10, 8, 20],
      [10, 8, -20],
      [10, 8, 20],
    ]);
    // The shape's x points along the part's z.
    expect(positions(read([], [`${hole} [ori=0 0 -1 0 1 0 1 0 0] [grid=3 1 20 0]`]))).toEqual([[0, 0, 0], [0, 0, 20], [0, 0, 40]]);
  });

  it('reads the grid form with a count and a step for all three directions', () => {
    const bar = '0 !LDCAD SNAP_CYL [caps=two] [secs=R 4 60]';
    expect(positions(read([], [`${bar} [grid=1 C 2 C 2 0 80 60]`]))).toEqual([
      [0, -40, -30],
      [0, -40, 30],
      [0, 40, -30],
      [0, 40, 30],
    ]);
    expect(positions(read([], [`${bar} [grid=2 1 3 20 0 -8.5]`]))).toHaveLength(6);
    expect(() => read([], [`${bar} [grid=2 C 2 20]`])).toThrow('Bad grid');
  });

  it('repairs a mirrored orientation and keeps its axis', () => {
    const [hole] = read([], ['0 !LDCAD SNAP_CYL [gender=F] [secs=R 6 4] [ori=1 0 0 0 -1 0 0 0 1]']);
    expect([clean(hole!.axis), clean(hole!.rotation)]).toEqual([[0, 1, 0], [-1, 0, 0, 0, -1, 0, 0, 0, 1]]);
  });

  it('includes another shadow file with what that one includes, but not what its part inherits', () => {
    const more = {
      'a.dat': '0 !LDCAD SNAP_INCL [ref=s\\b.dat] [pos=1 0 0]',
      's/b.dat': '0 !LDCAD SNAP_CYL [gender=F] [secs=R 6 4] [pos=0 5 0]',
    };
    expect(positions(read([], ['0 !LDCAD SNAP_INCL [ref=a.dat] [pos=0 0 7]'], more))).toEqual([[1, 5, 7]]);
  });

  it('starts a centered shape half its length back along its axis', () => {
    const [clip] = read([], ['0 !LDCAD SNAP_CLP [radius=4] [length=8] [center=true] [pos=0 2 -20] [ori=0 1 0 -1 0 0 0 0 1]']);
    expect([clean(clip!.axis), clean(clip!.position)]).toEqual([[-1, 0, 0], [4, 2, -20]]);
  });

  it('centers hinge fingers on their position, unless told not to', () => {
    const line = '0 !LDCAD SNAP_FGR [seq=18 4 18] [radius=4] [pos=0 20 0]';
    expect(positions(read([], [line, `${line} [center=false]`]))).toEqual([[0, 40, 0], [0, 20, 0]]);
  });

  it('alternates hinge fingers and gaps from the first gender', () => {
    expect(read([], ['0 !LDCAD SNAP_FGR [group=h] [genderOfs=F] [seq=18 4 18] [radius=4]'])[0]).toMatchObject({
      kind: 'fingers',
      group: 'h',
      fingers: [
        { gender: 'female', width: 18 },
        { gender: 'male', width: 4 },
        { gender: 'female', width: 18 },
      ],
    });
  });

  it('gives a springy lip the shape of the section it extends', () => {
    expect(read([], ['0 !LDCAD SNAP_CYL [secs=L_ 6.25 2   A 6 16   R 8 2   _L 8.5 1]'])[0]).toMatchObject({
      sections: [
        { shape: 'axle', radius: 6.25, flexible: true },
        { shape: 'axle', radius: 6, flexible: false },
        { shape: 'round', radius: 8, flexible: false },
        { shape: 'round', radius: 8.5, flexible: true },
      ],
    });
  });

  it('lists a shape once when a part repeats what its sub-file says', () => {
    expect(read([use('stud.dat')], [STUD.replace('[ID=studC] ', '')])).toHaveLength(1);
  });

  it('refuses a meta it does not know instead of skipping it', () => {
    expect(() => read([], ['0 !LDCAD SNAP_NEW [a=1]'])).toThrow('Unknown shadow meta');
  });
});

describe('our own data', () => {
  const at = (x: number) => `0 !LDCAD SNAP_CYL [gender=F] [secs=R 6 4] [pos=${x} 8 0]`;
  const readWith = (own: Record<string, OwnConnections>, shadow: Record<string, string> = {}): Connection[] => {
    const files: Record<string, string> = { 'x.dat': `0 X\n${use('half.dat', undefined, '100 0 0')}`, 'half.dat': '0 Half' };
    return new ConnectionReader({
      load: (name) => parseLDrawFile(files[name]!),
      shadow: (name) => shadow[name],
      own: (name) => own[name],
    }).read('x.dat');
  };

  it('is added after the shadow file, which cannot clear it', () => {
    const shadow = { 'x.dat': `0 !LDCAD SNAP_CLEAR\n${at(1)}` };
    expect(positions(readWith({ 'x.dat': { add: at(2) } }, shadow))).toEqual([[1, 8, 0], [2, 8, 0]]);
  });

  it('is inherited by the parts that use the file', () => {
    expect(positions(readWith({ 'half.dat': { add: at(2) } }))).toEqual([[102, 8, 0]]);
  });

  it('takes a wrong shape away, and complains when there is none', () => {
    const shadow = { 'x.dat': `${at(1)}\n${at(2)}` };
    expect(positions(readWith({ 'x.dat': { drop: [[1, 8, 0]] } }, shadow))).toEqual([[2, 8, 0]]);
    expect(() => readWith({ 'x.dat': { drop: [[3, 8, 0]] } }, shadow)).toThrow('Nothing to drop at 3 8 0 in x.dat');
  });
});
