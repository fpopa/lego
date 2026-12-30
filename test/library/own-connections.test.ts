import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBuild } from '../../src/checker/check.ts';
import { dataFolder } from '../../src/data/folder.ts';
import { parseBuild } from '../../src/format/build.ts';
import { parseLDrawFile } from '../../src/ldraw/file.ts';
import { NOTED_PARTS, OWN_FILES } from '../../src/ldraw/own-connections.ts';
import { add, scale, type Vec3 } from '../../src/transform.ts';
import { library, ownedParts } from './owned.ts';
import { Underside, type Place } from './stud-fit.ts';

/** Where studs can enter from below. A hole with two open ends may be declared from its top. */
function studHoles(id: string): Vec3[] {
  return library.connections(id).flatMap((c) => {
    if (c.kind !== 'cylinder' || c.gender !== 'female' || c.group !== undefined || Math.abs(c.axis[1]) < 0.99) return [];
    const long = c.sections.reduce((sum, s) => sum + s.length, 0);
    const ends = [
      { open: !c.closed.start, section: c.sections[0]!, at: c.position, into: c.axis[1] },
      { open: !c.closed.end, section: c.sections.at(-1)!, at: add(c.position, scale(c.axis, long)), into: -c.axis[1] },
    ];
    return ends
      .filter((e) => e.open && e.into < 0 && e.section.shape !== 'axle' && e.section.radius === 6)
      .map((e) => e.at);
  });
}

/**
 * Places where the shape would hold a stud, but that are not holes of the part. The places between
 * holes, inside or beside the tubes, are recognized without this list.
 */
const NOT_HOLES: Record<string, string> = {
  '26601': 'the missing corner',
  '73878': 'notches in the wall for the studs beside it',
  '87620': 'a notch in the cut corner',
  '92279': 'notches for the studs beside it',
  '11213': 'between the ribs, half a stud off',
  '2419': 'between holes along the cut corners',
  '2450': 'between holes along the cut corner',
  '43722a': 'between holes along the slanted side',
  '43723a': 'between holes along the slanted side',
  '53401': 'half under the end of the track',
  '6014b': 'the rim itself',
  '92590': 'folds of the sack',
  '15254': 'the curve of an arch',
  '6182': 'the curve of an arch',
  '44674': 'the curve of a mudguard',
  '62361': 'the curve of a mudguard',
  '90397': 'half a stud off, under the board',
  '14704': 'the socket of the ball joint',
  '4070': 'the recess behind the headlight',
  '60470b': 'between the clips',
  '65886': 'between the clips',
  '2871a': 'where the motor goes',
  '2878': 'between the wheel guards',
  '29084': 'inside the buffers',
  '30248': 'half a stud past the ends of the skids, and beside the top plate',
  '73832': 'the vacant stud areas, open from above',
};

describe('the parts we own', () => {
  it('are all described or have a note', () => {
    expect(ownedParts.length).toBeGreaterThan(300);
    expect(ownedParts.filter((id) => library.connections(id).length === 0 && !library.note(id))).toEqual([]);
  });

  it('have a hole wherever their shape would hold a stud, and nowhere else', () => {
    const missing: string[] = [];
    const empty: string[] = [];
    for (const id of ownedParts) {
      const holes = studHoles(id);
      const shape = new Underside(library.geometry(id));
      const held = shape.held();
      const at = (x: number, z: number, places: readonly Place[]): boolean =>
        places.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8);
      const described = holes.map(([x, y, z]) => ({ x, y, z }));
      const either = (x: number, z: number): boolean => at(x, z, described) || at(x, z, held);
      const between = ({ x, z }: Place): boolean =>
        (either(x - 10, z) && either(x + 10, z)) ||
        (either(x, z - 10) && either(x, z + 10)) ||
        [-10, 10].every((a) => [-10, 10].every((b) => either(x + a, z + b)));
      // A pin's hole, wider at its ends, takes a stud too.
      const pinHoles = library.connections(id).flatMap((c) =>
        c.kind === 'cylinder' && c.gender === 'female' && Math.abs(c.axis[1]) > 0.99 && c.sections.some((s) => s.radius === 6)
          ? [{ x: c.position[0], y: c.position[1], z: c.position[2] }]
          : [],
      );
      // What goes around or into another part is not built upon.
      if (!(id in NOT_HOLES) && library.note(id)?.is !== 'accessory') {
        for (const p of held) if (!at(p.x, p.z, pinHoles) && !at(p.x, p.z, described) && !between(p)) missing.push(`${id} at ${p.x} ${p.y} ${p.z}`);
      }
      for (const p of described) if (shape.fit(p).gap === 360) empty.push(`${id} at ${p.x} ${p.y} ${p.z}`);
    }
    expect({ missing, empty }).toEqual({ missing: [], empty: [] });
  }, 60_000);

  it('are the only ones with own data, and have no needless exceptions', () => {
    const files = new Set<string>();
    const visit = (name: string): void => {
      if (files.has(name)) return;
      files.add(name);
      const path = ['parts', 'p'].map((sub) => join(dataFolder(), 'ldraw', sub, name)).find((p) => existsSync(p))!;
      for (const line of parseLDrawFile(readFileSync(path, 'utf8')).lines) if (line.kind === 'ref') visit(line.file);
    };
    for (const id of ownedParts) visit(`${id}.dat`);
    // 11208 is the rim of an owned tyre.
    expect(OWN_FILES.filter((f) => !files.has(f))).toEqual(['11208.dat']);
    expect(NOTED_PARTS.filter((id) => !ownedParts.includes(id))).toEqual([]);
    expect(Object.keys(NOT_HOLES).filter((id) => !ownedParts.includes(id))).toEqual([]);
  });
});

type Piece = readonly [part: string, position: Vec3, rotation?: readonly number[]];

/** The checker's word on pieces placed together. */
async function check(...pieces: Piece[]): Promise<{ collision: string; connection: string }> {
  const add = pieces.map(([part, position, rotation], i) => ({
    id: `p${i}`, part, color: 4, position, ...(rotation && { rotation }),
  }));
  const parsed = parseBuild({ format: 'brick-build', version: 1, title: 'Test', description: '', steps: [{ add }] });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  const { rules } = await checkBuild(parsed.build, library, { rules: ['collision', 'connection'] });
  const verdict = (name: string): string => rules.find((r) => r.rule === name)!.verdict;
  return { collision: verdict('collision'), connection: verdict('connection') };
}

const GOOD = { collision: 'pass', connection: 'pass' };

/** Its bottom, then where the middle of a 2 x 4 brick can go below it, then above it. */
const PLATES: Record<string, { bottom: number; below: [number, number][]; above: [x: number, y: number, z: number][] }> = {
  '1745': { bottom: 8, below: [[0, 10], [20, 10], [-40, -10]], above: [] },
  '3065p06': { bottom: 24, below: [[0, 10], [20, -10]], above: [[0, 0, 10], [40, 0, -10]] },
  '3668': { bottom: 32, below: [[0, 0], [20, 0], [-60, 20]], above: [] },
  '43722a': { bottom: 8, below: [[20, 10], [40, -30], [20, 30]], above: [[40, 0, 10], [40, 0, -10]] },
  '43723a': { bottom: 8, below: [[-20, 10], [-40, -30], [-20, 30]], above: [[-40, 0, 10], [-40, 0, -10]] },
  '5175': { bottom: 8, below: [[0, 10], [20, 10], [-60, 30]], above: [[0, 0, 10], [40, 0, 30]] },
  '65886': { bottom: 8, below: [[0, 10], [20, -10], [-40, -30]], above: [] },
  '6805': { bottom: 8, below: [[0, 0], [20, 20], [-40, 0]], above: [] },
  '69958': { bottom: 16, below: [[0, 0], [-120, -140], [140, 80], [40, 20], [160, 160]], above: [] },
  '7133': { bottom: 24, below: [[0, 10], [20, -10]], above: [[0, 0, 10], [40, 0, 10]] },
  '7134': { bottom: 24, below: [[0, 10], [20, -10]], above: [] },
  '71771': { bottom: 16, below: [[0, -50], [-60, -30], [80, -70]], above: [] },
  '71772p01': { bottom: 16, below: [[0, 0], [-120, -60], [140, 20], [160, 80]], above: [] },
  '7835': { bottom: 0, below: [[0, 10], [40, -10]], above: [] },
};

describe('a 2 x 4 brick', () => {
  it.each(Object.entries(PLATES))('joins %s below and above, stud on stud', async (id, { bottom, below, above }) => {
    for (const [x, z] of below) expect({ x, z, ...(await check([id, [0, 0, 0]], ['3001', [x, bottom, z]])) }).toEqual({ x, z, ...GOOD });
    for (const [x, y, z] of above) {
      expect({ x, y, z, ...(await check([id, [0, 0, 0]], ['3001', [x, y - 24, z]])) }).toEqual({ x, y, z, ...GOOD });
    }
  });

  it.each(Object.entries(PLATES))('does not join %s beside a hole, too low or too high', async (id, { bottom, below }) => {
    const [x, z] = below[0]!;
    for (const [dx, dy, dz] of [[5, 0, 0], [0, 0, 5], [0, 5, 0], [0, -3, 0]] as const) {
      const { collision, connection } = await check([id, [0, 0, 0]], ['3001', [x + dx, bottom + dy, z + dz]]);
      expect([dx, dy, dz, collision === 'pass' && connection === 'pass']).toEqual([dx, dy, dz, false]);
    }
  });

  it.each<[string, Vec3]>([
    ['69958', [-70, 16, -70]],
    ['69958', [70, 16, 70]],
    ['71772p01', [70, 16, 0]],
  ])('does not join %s in its opening', async (id, at) => {
    expect((await check([id, [0, 0, 0]], ['3001', at])).connection).not.toBe('pass');
  });
});

describe('other parts', () => {
  const alongX = [0, 0, -1, 0, 1, 0, 1, 0, 0];
  const alongMinusX = [0, 0, 1, 0, 1, 0, -1, 0, 0];
  it.each<[string, Piece[]]>([
    ['a wheel with its tyre on a pin', [['4600', [0, 0, 0]], ['93594', [30, 5, 0], alongX], ['50951', [30, 5, 0], alongX]]],
    ['a windscreen with its glass', [['13760', [0, 0, 0]], ['13756', [0, 0, 0]]]],
    ['a helmet with its visor, on a head', [['3626c', [0, 0, 0]], ['30124b', [0, 0, 0]], ['2447b', [0, 7.94, 0.69]]]],
    ['a train axle with two wheels in its bogie', [
      ['2878', [0, 0, 0]], ['57877', [0, 34, 0]], ['57878', [50, 34, 0], alongX], ['57878', [-50, 34, 0], alongMinusX],
    ]],
    ['two straight tracks', [['53401', [0, 0, 0]], ['53401', [320, 0, 0]]]],
    ['a straight and a flexible track', [['53401', [0, 0, 0]], ['64022', [200, 0, 0]]]],
    ['two train couplings', [['29084', [0, 0, 0]], ['29084', [0, 0, -140], [-1, 0, 0, 0, 1, 0, 0, 0, -1]]]],
    ['a hook in a ball socket', [['14704', [0, 0, 0]], ['30395', [0, 4, -20], [1, 0, 0, 0, 1, 0, 0, 0, 1]]]],
    ['a locking hinge', [['57360', [0, 0, 0]], ['53923', [0, 0, -20], [-1, 0, 0, 0, 1, 0, 0, 0, -1]]]],
    ['a blaster with its trigger', [
      ['69754', [0, 0, 0]], ['69755', [0, -16.5, -25.3], [1, 0, 0, 0, 0.70711, -0.70711, 0, 0.70711, 0.70711]],
    ]],
    ['a landing skid on a brick', [['30248', [0, 0, 0]], ['3001', [40, 32, 10]]]],
  ])('%s: all joined', async (_, pieces) => {
    expect((await check(...pieces)).connection).toBe('pass');
  });

  // Anything larger would hit the pins beside the holes, or the drops that hang down around them.
  it.each([['40687', '3003'], ['65700', '3941']])('%s joins %s below and above', async (id, brick) => {
    expect(await check([id, [0, 0, 0]], [brick, [0, 8, 0]])).toEqual(GOOD);
    expect(await check([id, [0, 0, 0]], [brick, [0, -24, 0]])).toEqual(GOOD);
    expect(await check([id, [0, 0, 0]], [brick, [5, 8, 0]])).not.toEqual(GOOD);
  });

  // At the places that the frame's own drawing names for its windows.
  it('a round corner window holds two panes, one in each opening', async () => {
    const frame: Piece = ['73878', [0, 0, 0]];
    const panes: Piece[] = [
      ['38320', [18.1773, 0, -43.8843], [0.92388, 0, -0.38268, 0, 1, 0, 0.38268, 0, 0.92388]],
      ['38320', [43.8843, 0, -18.1773], [0.38268, 0, -0.92388, 0, 1, 0, 0.92388, 0, 0.38268]],
    ];
    expect(await check(frame, ...panes)).toEqual(GOOD);
    expect((await check(frame, ['38320', [43.8843, 0, -28.1773], panes[1]![2]!])).connection).not.toBe('pass');
  });

  it('does not put a tyre on a rim it is not made for', async () => {
    expect((await check(['34337', [0, 0, 0]], ['58090', [0, 0, 0]])).connection).not.toBe('pass');
  });
});
