import { describe, expect, it } from 'vitest';
import { checkBuild, waysIn } from '../../src/checker/check.ts';
import { Memory } from '../../src/checker/memory.ts';
import type { RuleName } from '../../src/checker/report.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { checkPieces, parseBuild, type Build } from '../../src/format/build.ts';

/** Stability and order: what needs steps. The rules on single moments are in checker.test.ts. */
const library = openLibrary();

/** `part` may be "@name" for an assembly. */
type Row = readonly [id: string, part: string, position: number[], rotation?: number[]];
type Steps = readonly (readonly Row[])[];

function build(steps: Steps, assemblies: Record<string, Steps> = {}): Build {
  const list = (s: Steps) =>
    s.map((rows) => ({
      add: rows.map(([id, part, position, rotation]) => ({
        id,
        ...(part.startsWith('@') ? { assembly: part.slice(1) } : { part, color: 4 }),
        position,
        ...(rotation && { rotation }),
      })),
    }));
  const own = Object.fromEntries(Object.entries(assemblies).map(([k, s]) => [k, { title: k, steps: list(s) }]));
  const parsed = parseBuild({ format: 'brick-build', version: 1, title: 'Test', description: '', steps: list(steps), assemblies: own });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  expect(checkPieces(parsed.build, library)).toEqual([]);
  return parsed.build;
}

async function check(b: Build, ...rules: RuleName[]) {
  const report = await checkBuild(b, library, { rules });
  return { verdict: report.verdict, says: report.rules.flatMap((r) => r.findings.map((f) => `${f.verdict}: ${f.message}`)), rules: report.rules };
}

const BASE: Row = ['base', '3811', [0, 0, 0]];

describe('stability of real parts', () => {
  /** A 1 x 16 brick that sits with one stud on a foot of 2 x 4, with 2 x 4 bricks stacked near its far end. */
  const arm = (load: number): Build =>
    build([
      [BASE],
      [['foot', '3001', [0, -24, 0]]],
      [['arm', '2465', [180, -48, 10]]],
      ...Array.from({ length: load }, (_, i): Row[] => [[`load-${i}`, '3001', [300, -72 - 24 * i, 0]]]),
    ]);

  // By hand. The arm turns over the edge of the foot, at x = 40. The stud at x = 30 is gripped at four spots,
  // 4, 10, 10 and 16 LDU from there: 40 LDU x 980 mN = 39,200. The arm (5.87 g = 57.6 mN, 140 LDU out) takes
  // 8,066 of it. Each load brick (2.29 g = 22.5 mN, 260 LDU out) takes 5,843.
  //   With 0.8 of the grip: (31,360 - 8,066) / 5,843 = 3.99 bricks. With 1.25: (49,000 - 8,066) / 5,843 = 7.01.
  it.each([[0, 'pass'], [3, 'pass'], [5, 'unknown'], [8, 'fail']] as const)('an arm on one stud with %i bricks at its end: %s', async (load, verdict) => {
    expect((await check(arm(load), 'stability')).verdict).toBe(verdict);
  });

  it('names what comes off and what gives way', async () => {
    const { rules } = await check(arm(8), 'stability');
    const [finding] = rules[0]!.findings;
    expect(finding!.pieces).toContain('arm');
    expect(finding!.pieces).not.toContain('foot');
    expect(finding!.message).toMatch(/^When finished, "arm", "load-0".* cannot hold: .*What gives way: "arm" from "foot" \(1 stud\)/);
    // One fault, told once, and not again for the steps on the way.
    expect(rules[0]!.findings).toHaveLength(1);
    expect(rules[0]!.summary).toMatch(/not looked at until the rest is mended/);
  });

  const tee: Steps = [[['foot', '3005', [0, 0, 0]]], [['arm', '2465', [150, -24, 0]]]];

  it('says how far a build that tips over is out of balance', async () => {
    // By hand: 0.417 g at x = 0 and 5.87 g at x = 150 balance at x = 140; the foot ends at x = 10.
    const { says } = await check(build(tee), 'stability');
    expect(says).toHaveLength(1);
    expect(says[0]).toMatch(/^fail: When finished, the build tips over: .* lies 130\.\d+ LDU outside .*direction \(1, 0, 0\)/);
  });

  it('looks at every step: what stands in the end may fall before', async () => {
    const { says } = await check(build([tee.flat(), [['leg', '3005', [300, 0, 0]]]]), 'stability');
    expect(says).toHaveLength(1);
    expect(says[0]).toMatch(/^fail: After step 1, the build tips over/);
  });

  it('lets a sub-assembly be held in the hand while it is built', async () => {
    const placed: Steps = [[BASE], [['leg', '3005', [310, -24, 10]]], [['t', '@tee', [10, -24, 10]]]];
    expect((await check(build(placed, { tee }), 'stability', 'order')).says).toEqual([]);
  });

  it('finds what hangs in the air', async () => {
    const { says } = await check(build([[BASE], [['high', '3003', [0, -72, 0]]]]), 'stability');
    expect(says).toEqual([expect.stringMatching(/^fail: When finished, nothing holds "high" up/)]);
  });

  it('lets a loose piece lie on others, but not beyond their edge', async () => {
    const tile = (x: number) => build([[BASE], [['low', '3068b', [0, -8, 0]]], [['loose', '3068b', [x, -16, 0]]]]);
    expect((await check(tile(15), 'stability')).verdict).toBe('pass');
    const { rules } = await check(tile(25), 'stability');
    expect(rules[0]!).toMatchObject({ verdict: 'fail', findings: [{ pieces: ['loose'] }] });
  });
});

describe('order', () => {
  it('sends a piece that is walled in to the step before the wall', async () => {
    const steps: Steps = [
      [BASE],
      [['left', '3003', [-40, -24, 0]], ['right', '3003', [40, -24, 0]]],
      [['roof', '3034', [0, -32, 0]]],
      [['middle', '3003', [0, -24, 0]]],
    ];
    const { says } = await check(build(steps), 'order');
    expect(says).toEqual([expect.stringMatching(/^fail: Step 4: "middle" cannot be brought .*barred by "roof"\. Move it to step 3, before "roof" goes on\.$/)]);
    const mended = steps.map((s, i) => (i === 2 ? [...steps[3]!, ...s] : s)).slice(0, 3);
    expect((await check(build(mended), 'order')).says).toEqual([]);
  });

  it('sends a piece that joins nothing yet to the step that brings what it joins', async () => {
    const { says } = await check(build([[BASE], [['high', '3003', [0, -48, 0]]], [['low', '3003', [0, -24, 0]]]]), 'order');
    expect(says[0]).toMatch(/^fail: Step 2: "high" does not join anything that is there\. Move it to step 3, which adds "low", which it joins\.$/);
  });

  describe('pieces laid on the table for a later step', () => {
    const plates: Row[] = [['left', '3020', [0, 0, 0]], ['right', '3020', [80, 0, 0]]];
    const across: Row[] = [['across', '3020', [40, -8, 0]]];
    const other: Row[] = [['on-left', '3003', [-20, -24, 0]]];

    it('accepts them when the next step joins them', async () => {
      const { says, rules } = await check(build([plates, across]), 'order');
      expect(says).toEqual([]);
      expect(rules[0]!.accepted.map((a) => a.message)).toEqual([
        'Step 1: "left" lies on the table until step 2 joins it to the rest.',
        'Step 1: "right" lies on the table until step 2 joins it to the rest.',
      ]);
    });

    it('hints to join them sooner when it takes longer', async () => {
      const { says, rules } = await check(build([plates, other, across]), 'order');
      expect(says).toEqual([]);
      expect(rules[0]!.accepted).toHaveLength(2);
      expect(rules[0]!.accepted[0]!.message).toMatch(/until step 3 joins it to the rest\. Joining it sooner/);
    });

    it('refuses only the one that nothing ever joins', async () => {
      const { says, rules } = await check(build([plates, other]), 'order');
      expect(says).toHaveLength(1);
      expect(says[0]).toMatch(/^fail: Step 1: "right" does not join/);
      expect(rules[0]!.accepted.map((a) => a.message)).toEqual(['Step 1: "left" lies on the table until step 2 joins it to the rest.']);
    });

    it('refuses them when they do not lie on the table', async () => {
      const high: Row[] = [['base', '3020', [0, 0, 0]], ['high', '3020', [0, -16, 0]]];
      const { says } = await check(build([high, [['between', '3020', [0, -8, 0]]]]), 'order');
      expect(says[0]).toMatch(/^fail: Step 1: "high" does not join/);
    });
  });

  it('puts the pieces of one step on in whatever order works', async () => {
    const { says } = await check(build([[BASE], [['high', '3003', [0, -48, 0]], ['low', '3003', [0, -24, 0]]]]), 'order');
    expect(says).toEqual([]);
  });

  it('puts a sub-assembly on as one: what it carries underneath can be in the way', async () => {
    const tee: Steps = [[['foot', '3005', [0, 0, 0]]], [['arm', '2465', [150, -24, 0]]]];
    const late = build([[BASE], [['t', '@tee', [10, -24, 10]]], [['leg', '3005', [310, -24, 10]]]], { tee });
    expect((await check(late, 'order')).says).toEqual([expect.stringMatching(/^fail: Step 3: "leg" .*Move it to step 2, before "t" goes on\.$/)]);
  });

  it('looks inside an assembly too, and names it', async () => {
    const wrong: Steps = [[['low', '3003', [0, 0, 0]]], [['high', '3003', [0, -48, 0]]], [['between', '3003', [0, -24, 0]]]];
    const { says } = await check(build([[BASE], [['tower', '@tower', [0, -24, 0]]]], { tower: wrong }), 'order');
    expect(says[0]).toMatch(/^fail: Assembly "tower", step 2: "tower\/high" does not join anything/);
  });

  it('lets a piece come in from the side and then go down, under something that hangs over it', async () => {
    // The plate is 2 bricks above the base, so there is room to lift the tile off its studs but not out.
    const under: Steps = [
      [BASE],
      [['post', '3003', [-40, -24, 0]], ['post-2', '3003', [-40, -48, 0]]],
      [['roof', '3034', [20, -56, 0]]],
      [['under', '3022', [0, -8, 0]]],
    ];
    expect((await check(build(under), 'order')).says).toEqual([]);
    expect(waysIn(build(under), library).at(-1)).toEqual({ step: 3, path: 'under', way: [0, 1, 0], distance: 5, before: expect.anything() });
  });

  it('gives the way in of every item, in the order they can go on', () => {
    const b = build([[BASE], [['high', '3003', [0, -48, 0]], ['low', '3003', [0, -24, 0]]], [['side', '3024', [0, -40, -18], [1, 0, 0, 0, 0, -1, 0, 1, 0]]]]);
    const ways = waysIn(b, library);
    expect(ways.map((w) => w.path)).toEqual(['base', 'low', 'high', 'side']);
    expect(ways[1]).toEqual({ step: 1, path: 'low', way: [0, 1, 0], distance: 4 });
  });

  // The rule lets the halves of these pass through each other, so nothing else would notice a wrong side.
  const clip: Row = ['clip', '4085c', [0, 0, 0]];
  const bar: Row = ['bar', '30374', [0, -30, -20]];
  it.each<[string, Row, Row, number[]]>([
    ['a bar into the mouth of a clip', clip, bar, [0, 0, 1]],
    ['a clip onto a bar, mouth first', bar, clip, [0, 0, -1]],
    ['the top of a hinge brick from above', ['base', '3937', [0, 0, 0]], ['top', '3938', [0, 0, 0]], [0, 1, 0]],
    ['the fingers of a hinge toward each other', ['arm', '57360', [0, 0, 0]], ['other', '53923', [0, 0, -20], [-1, 0, 0, 0, 1, 0, 0, 0, -1]], [0, 0, 1]],
    ['a ball toward its socket', ['socket', '14704', [0, 0, 0]], ['hook', '30395', [0, 4, -20]], [0, 0, 1]],
    ['glass through the open side of its frame, not through its top', ['frame', '60592', [0, 0, 0]], ['glass', '60601', [0, 0, 0]], [0, 0, 1]],
  ])('puts %s', (_, there, piece, way) => {
    const found = waysIn(build([[there], [piece]]), library).at(-1)!.way!;
    found.forEach((v, k) => expect(v).toBeCloseTo(way[k]!, 6));
  });
});

describe('overlaps that are known to be the drawing\'s', () => {
  const figure = (head: number, part = '3838') =>
    build([[['torso', '973', [0, 0, 0]]], [['tank', part, [0, 0, 0]]], [['head', '3626c', [0, head, 0]]]]);

  it('accepts a head on the air tanks around its neck, and says why', async () => {
    const { verdict, rules } = await check(figure(-27), 'collision');
    expect(verdict).toBe('pass');
    expect(rules[0]!.accepted).toEqual([{ pieces: ['tank', 'head'], message: expect.stringMatching(/overlap by 0\.8\d* LDU, as expected: air tanks/) }]);
  });

  it('still refuses more than that', async () => {
    const { verdict, rules } = await check(figure(-25), 'collision');
    expect(verdict).toBe('fail');
    expect(rules[0]!.accepted).toEqual([]);
  });

  it('takes the links of a hose as joined where they run into each other', async () => {
    const hose = (apart: number) => build([[['a', '754', [0, 0, 0]], ['b', '754', [0, apart, 0]]]]);
    expect((await check(hose(3), 'collision', 'connection')).verdict).toBe('pass');
    expect((await check(hose(12), 'connection')).verdict).not.toBe('pass');
  });
});

it('checks the steps of 500 pieces in seconds', async () => {
  const bricks = Array.from({ length: 9 * 56 }, (_, i): Row => {
    const [x, y, z] = [i % 7, Math.floor(i / 7) % 9, Math.floor(i / 63)];
    return [`b${i}`, '3001', [-280 + x * 80 + (y % 2) * 40, -24 * (y + 1), -280 + z * 40]];
  });
  const steps: Row[][] = [[BASE]];
  for (let i = 0; i < bricks.length; i += 10) steps.push(bricks.slice(i, i + 10));
  const started = performance.now();
  const { says } = await check(build(steps), 'stability', 'order');
  const seconds = (performance.now() - started) / 1000;
  expect(says).toEqual([]);
  // About 3 on this project's Mac.
  expect(seconds).toBeLessThan(30);
});

describe('a memory passed from one draft to the next', () => {
  /** A wall of 2 x 4 bricks in bond, 10 long and 8 high, with a shelf that sticks out near the top. */
  const wall = (change: (steps: Row[][]) => void = () => {}): Build => {
    const steps: Row[][] = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 10 }, (_, x): Row => [`${y}-${x}`, '3001', [80 * x + 40 * (y % 2), -24 * y - 24, 0]]),
    );
    steps.push([['shelf', '3795', [760 + 80, -200, 0]]]);
    change(steps);
    return build(steps);
  };
  const drafts: [name: string, build: Build][] = [
    ['the first', wall()],
    ['the same again', wall()],
    ['one brick less in the middle', wall((s) => s[3]!.splice(4, 1))],
    ['a load on the shelf', wall((s) => s.push([['load', '3001', [860, -224, 0]]]))],
    ['a load too many', wall((s) => s.push(Array.from({ length: 30 }, (_, i): Row => [`load-${i}`, '3001', [860, -224 - 24 * i, 0]])))],
    ['a brick in the air', wall((s) => s[2]!.push(['air', '3001', [0, -600, 0]]))],
    ['a step taken out', wall((s) => s.splice(8, 1))],
    ['the first once more', wall()],
  ];

  it('changes no word of any answer', async () => {
    let memory = new Memory();
    const verdicts = new Set<string>();
    for (const [name, draft] of drafts) {
      const fresh = await checkBuild(draft, library);
      expect(await checkBuild(draft, library, { memory }), name).toEqual(fresh);
      verdicts.add(fresh.rules.find((r) => r.rule === 'stability')!.verdict);
      // As the command does it: through a file.
      memory = new Memory(JSON.parse(JSON.stringify(memory.save(100_000))));
    }
    expect([...verdicts].sort()).toContain('fail');
    expect([...verdicts].sort()).toContain('pass');
  });
});
