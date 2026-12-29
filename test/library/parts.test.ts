import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openLibrary } from '../../src/data/folder.ts';
import { checkPieces, flattenBuild, parseBuild } from '../../src/format/build.ts';
import type { Connection } from '../../src/ldraw/connections.ts';

const library = openLibrary();
const near = (v: readonly number[]) => v.map((n) => Math.round(n * 100) / 100 + 0);
const at = (id: string, wanted: (c: Connection) => boolean) =>
  library.connections(id).filter(wanted).map((c) => near(c.position));
const isStud = (c: Connection) => c.kind === 'cylinder' && c.gender === 'male' && c.sections[0]?.radius === 6;
const isTube = (c: Connection) => c.kind === 'cylinder' && c.gender === 'female' && c.sections[0]?.radius === 6;

describe('real parts', () => {
  it('has the 2 x 4 brick at its real size, 80 x 24 x 40 LDU and 4 of stud', () => {
    expect(library.info('3001').name).toBe('Brick  2 x  4');
    expect(library.geometry('3001').bounds).toEqual({ min: [-40, -4, -20], max: [40, 24, 20] });
  });

  it('gives the 2 x 4 brick 8 studs on top and 8 holes below, 20 LDU apart', () => {
    const grid = (y: number) => [-30, -10, 10, 30].flatMap((x) => [-10, 10].map((z) => [x, y, z]));
    expect(at('3001', isStud).sort()).toEqual(grid(0).sort());
    expect(at('3001', isTube).sort()).toEqual(grid(24).sort());
  });

  it('does not list the hole of a 1 x 1 plate twice', () => {
    expect(at('3024', isTube)).toEqual([[0, 8, 0]]);
  });

  it('finds the clip, the hinge halves and the ball joint', () => {
    expect(library.connections('4085c').some((c) => c.kind === 'clip' && c.radius === 4)).toBe(true);
    const fingers = ['3937', '3938'].map((id) => library.connections(id).find((c) => c.kind === 'fingers')!);
    // Closed, the two halves are in the same place, with a finger where the other has a gap.
    expect(near(fingers[0]!.position)).toEqual(near(fingers[1]!.position));
    expect(fingers[0]!.group).toBe(fingers[1]!.group);
  });

  // The volume a closed surface encloses comes out positive only when its faces point outward.
  it.each(['3001', '3005', '3040b', '3062b', '3937', '3938', '4085c'])('has %s with its faces outward', (id) => {
    const { triangles: t, windingKnown } = library.geometry(id);
    let volume = 0;
    for (let i = 0; i < t.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.subarray(i, i + 9) as unknown as number[];
      volume += (ax! * (by! * cz! - bz! * cy!) - ay! * (bx! * cz! - bz! * cx!) + az! * (bx! * cy! - by! * cx!)) / 6;
    }
    expect(windingKnown).toBe(true);
    expect(volume).toBeGreaterThan(0);
  });

  it('reads the color table', () => {
    expect(library.colors.get(4)).toMatchObject({ name: 'Red', legoId: 21, finish: 'solid', opacity: 1 });
    expect(library.colors.get(47)?.opacity).toBeCloseTo(0.5, 1);
    expect(library.colors.size).toBeGreaterThan(200);
  });
});

describe('examples', () => {
  const folder = join(import.meta.dirname, '../../examples');
  it.each(readdirSync(folder).filter((f) => f.endsWith('.json')))('%s is valid and uses real parts', (file) => {
    const result = parseBuild(JSON.parse(readFileSync(join(folder, file), 'utf8')));
    if (!result.ok) throw new Error(JSON.stringify(result.problems, null, 2));
    expect(checkPieces(result.build, library)).toEqual([]);
    expect(flattenBuild(result.build).length).toBeGreaterThan(1);
  });
});
