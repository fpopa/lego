import { beforeAll, describe, expect, it } from 'vitest';
import { loadSolver, type Solver } from '../../src/checker/solver.ts';
import { cross, GROUND, Statics, type Body, type Force, type Range, type Start } from '../../src/checker/statics.ts';
import { add, scale, type Vec3 } from '../../src/transform.ts';

let open: Solver;
beforeAll(async () => void (open = await loadSolver()));

type Case = readonly [force: Force, range: Range];
const UP: Vec3 = [0, -1, 0];
/** A foot on the table: it pushes and never pulls. */
const foot = (b: number, x: number, z = 0): Case => [{ a: GROUND, b, at: [x, 0, z], way: UP }, [0, Infinity]];

function balance(bodies: readonly Body[], cases: readonly Case[]) {
  const statics = new Statics(bodies, cases.map(([f]) => f), open);
  return statics.balance(() => true, (j) => cases[j]![1])!;
}

/** All of these are worked out on paper: weights in mN, places in LDU, -y up. */
describe('Statics', () => {
  it('lets a body stand while its center of gravity is over its feet, and tip when it is not', () => {
    const feet = [foot(0, -10, -10), foot(0, -10, 10), foot(0, 10, -10), foot(0, 10, 10)];
    expect(balance([{ weight: 50, center: [9.9, -30, 0] }], feet).holds).toBe(true);
    const tips = balance([{ weight: 50, center: [10.1, -30, 0] }], feet);
    expect(tips.holds).toBe(false);
    // It goes down, turning clockwise as seen from the front: around the feet at x = 10.
    expect(tips.motions[0]!.move[1]).toBeGreaterThan(0);
    expect(tips.motions[0]!.spin[2]).toBeGreaterThan(0);
  });

  it('gives a lever its limit: grips at 0 and 10 that hold 100 each carry 50 as far out as 20', () => {
    // Around the grip at 0: 50 * d = R * 10. So R = 5 * d, which is 100 at d = 20.
    const grip = (x: number): Case => [{ a: GROUND, b: 0, at: [x, 0, 0], way: UP }, [-100, 100]];
    expect(balance([{ weight: 50, center: [19.9, 0, 0] }], [grip(0), grip(10)]).holds).toBe(true);
    expect(balance([{ weight: 50, center: [20.1, 0, 0] }], [grip(0), grip(10)]).holds).toBe(false);
  });

  it('adds up what hangs below: the top joint carries both weights, the lower one only its own', () => {
    const hang = (first: number, second: number) =>
      balance(
        [{ weight: 30, center: [0, 10, 0] }, { weight: 40, center: [0, 30, 0] }],
        [
          [{ a: GROUND, b: 0, at: [0, 0, 0], way: UP }, [-first, first]],
          [{ a: 0, b: 1, at: [0, 20, 0], way: UP }, [-second, second]],
        ],
      );
    expect(hang(70.1, 40.1).holds).toBe(true);
    const top = hang(69.9, 40.1);
    expect(top.holds).toBe(false);
    expect(top.motions[0]!.move[1]).toBeCloseTo(top.motions[1]!.move[1], 6);
    const lower = hang(70.1, 39.9);
    expect(lower.motions[0]!.move[1]).toBeCloseTo(0, 6);
    expect(lower.motions[1]!.move[1]).toBeGreaterThan(0);
  });

  it('balances a seesaw only when weight times arm is the same on both sides', () => {
    const seesaw = (right: number) =>
      balance(
        [{ weight: 10, center: [0, -5, 0] }, { weight: 60, center: [-20, -15, 0] }, { weight: right, center: [30, -15, 0] }],
        [
          foot(0, 0, -5),
          foot(0, 0, 5),
          ...[-22, -18].flatMap((x) => [-2, 2].map((z): Case => [{ a: 0, b: 1, at: [x, -10, z], way: UP }, [0, Infinity]])),
          ...[28, 32].flatMap((x) => [-2, 2].map((z): Case => [{ a: 0, b: 2, at: [x, -10, z], way: UP }, [0, Infinity]])),
        ],
      ).holds;
    // The load may shift by 2 on its own support, so 60 * (18 to 22) has to meet right * (28 to 32).
    expect(seesaw(40)).toBe(true);
    expect(seesaw(33)).toBe(false);
    expect(seesaw(48)).toBe(false);
  });

  it('counts a body that is away as weighing nothing', () => {
    const forces: Case[] = [[{ a: GROUND, b: 0, at: [0, 0, 0], way: UP }, [-50, 50]]];
    const statics = new Statics([{ weight: 40, center: [0, 0, 0] }, { weight: 40, center: [0, 0, 0] }], forces.map(([f]) => f), open);
    expect(statics.balance((i) => i === 0, () => [-50, 50])!.holds).toBe(true);
    expect(statics.balance(() => true, () => [-50, 50])!.holds).toBe(false);
  });
});

/** The same numbers each time, so that a failure can be looked into. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Bricks of random length, laid on random places of the ones below, that grip each other at the corners of where they touch. */
function pile(seed: number, count: number): { bodies: Body[]; cases: Case[] } {
  const random = randomFrom(seed);
  const pick = (n: number): number => Math.floor(random() * n);
  const boxes: { x: number; z: number; w: number; d: number; layer: number }[] = [];
  const bodies: Body[] = [];
  const cases: Case[] = [];
  const share = (p: number, q: number, w: number, v: number): [number, number] => [Math.max(p, q), Math.min(p + w, q + v)];
  while (boxes.length < count) {
    const [w, d] = [20 * (1 + pick(6)), 20 * (1 + pick(2))];
    const under = boxes.length > 3 && random() < 0.85 ? boxes[pick(boxes.length)]! : undefined;
    const layer = under ? under.layer + 1 : 0;
    const box = { x: (under?.x ?? 20 * pick(20)) + 20 * (pick(7) - 3), z: (under?.z ?? 20 * pick(8)) + 20 * (pick(3) - 1), w, d, layer };
    const meets = (b: typeof box): boolean => share(b.x, box.x, b.w, w).reduce((p, q) => q - p) > 0 && share(b.z, box.z, b.d, d).reduce((p, q) => q - p) > 0;
    if (boxes.some((b) => b.layer === layer && meets(b))) continue;
    const near = boxes.flatMap((b, i) => (Math.abs(b.layer - layer) === 1 && meets(b) ? [i] : []));
    if (layer > 0 && near.length === 0) continue;
    const b = boxes.length;
    const y = (l: number): number => -24 * l;
    if (layer === 0) for (const x of [box.x, box.x + w]) for (const z of [box.z, box.z + d]) cases.push(foot(b, x, z));
    for (const i of near) {
      const [lower, upper] = boxes[i]!.layer < layer ? [i, b] : [b, i];
      const at = y(Math.max(boxes[i]!.layer, layer));
      const grip = (seed % 2 === 0 ? 5 : 100) * (1 + 5 * random());
      for (const x of share(boxes[i]!.x, box.x, boxes[i]!.w, w)) {
        for (const z of share(boxes[i]!.z, box.z, boxes[i]!.d, d)) {
          cases.push([{ a: lower, b: upper, at: [x, at, z], way: UP, extra: random() < 0.5 }, [0, Infinity]]);
          cases.push([{ a: lower, b: upper, at: [x, at, z], way: UP, extra: random() < 0.3 }, [-grip, grip]]);
        }
      }
    }
    boxes.push(box);
    bodies.push({ weight: (w * d) / 40, center: [box.x + w / 2, y(layer) - 12, box.z + d / 2] });
  }
  return { bodies, cases };
}

/** The whole calculation in one go, written out again without anything that `Statics` does to be quick: how much is missing. */
function missing(bodies: readonly Body[], cases: readonly Case[]): number {
  const [starts, rows, values]: [number[], number[], number[]] = [[0], [], []];
  const column = (entries: readonly (readonly [row: number, value: number])[]): void => {
    for (const [r, v] of entries) if (v !== 0) (rows.push(r), values.push(v));
    starts.push(rows.length);
  };
  for (const [{ a, b, at, way }] of cases) {
    column(
      [[a, -1], [b, 1]].flatMap(([body, sign]) =>
        body === GROUND ? [] : [...way, ...cross(add(at, scale(bodies[body!]!.center, -1)), way).map((t) => t / 10)].map((v, k) => [body! * 6 + k, sign! * v] as const),
      ),
    );
  }
  for (let r = 0; r < bodies.length * 6; r++) for (const sign of [1, -1]) column([[r, sign]]);
  const nowhere = bodies.length * 12;
  const found = open({
    cost: Float64Array.from([...cases.map(() => 0), ...Array<number>(nowhere).fill(1)]),
    starts: Int32Array.from(starts),
    rows: Int32Array.from(rows),
    values: Float64Array.from(values),
    lower: Float64Array.from([...cases.map(([, [min]]) => min), ...Array<number>(nowhere).fill(0)]),
    upper: Float64Array.from([...cases.map(([, [, max]]) => max), ...Array<number>(nowhere).fill(Infinity)]),
    target: Float64Array.from(bodies.flatMap(({ weight }) => [0, -weight, 0, 0, 0, 0])),
  })!;
  return found.values.subarray(cases.length).reduce((sum, v) => sum + v, 0);
}

describe('Statics, going on from one stage to the next', () => {
  it('says the same as the whole calculation, on random piles', () => {
    const seen = { holds: 0, falls: 0, open: 0, byPart: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const { bodies, cases } = pile(seed, 48);
      let largest = 0;
      const watched: Solver = (program) => {
        largest = Math.max(largest, program.target.length);
        return open(program);
      };
      const statics = new Statics(bodies, cases.map(([f]) => f), watched, 0);
      let last: Start | undefined;
      for (let count = 18; count <= bodies.length; count += 2) {
        largest = 0;
        const isHere = (i: number): boolean => i < count;
        const answer = statics.balance(isHere, (j) => (isHere(cases[j]![0].a) && isHere(cases[j]![0].b) ? cases[j]![1] : [0, 0]), last ? [last] : []);
        last = answer ?? last;
        if (largest < count * 6) seen.byPart++;
        const gone = missing(bodies.slice(0, count), cases.filter(([{ a, b }]) => isHere(a) && isHere(b)));
        if (!answer) seen.open++;
        else if (answer.holds) {
          seen.holds++;
          expect(gone, `pile ${seed} with ${count} bodies`).toBeLessThan(0.02);
        } else {
          seen.falls++;
          expect(gone, `pile ${seed} with ${count} bodies`).toBeGreaterThan(0.005);
        }
      }
    }
    // Enough of both, and of answers from only a part of the pile, or this shows nothing.
    expect(seen.byPart).toBeGreaterThan(100);
    expect(seen.holds).toBeGreaterThan(50);
    expect(seen.falls).toBeGreaterThan(50);
    expect(seen.open).toBe(0);
  }, 30_000);

  it('does not believe a solver that is wrong', () => {
    const { bodies, cases } = pile(3, 12);
    const range = (j: number): Range => cases[j]![1];
    const forces = cases.map(([f]) => f);
    const nothing: Solver = ({ cost, target }) => ({ values: new Float64Array(cost.length), prices: new Float64Array(target.length) });
    const wild: Solver = ({ cost, target }) => ({ values: new Float64Array(cost.length).fill(1e4), prices: new Float64Array(target.length).fill(1) });
    for (const wrong of [nothing, wild]) for (const few of [0, 40]) expect(new Statics(bodies, forces, wrong, few).balance(() => true, range)).toBeUndefined();
  });

  it('does not believe an earlier answer that no longer holds', () => {
    const forces: Force[] = [{ a: GROUND, b: 0, at: [0, 0, 0], way: UP }];
    const statics = new Statics([{ weight: 40, center: [0, 0, 0] }], forces, open, 0);
    const start = statics.balance(() => true, () => [-50, 50])!;
    expect(start.holds).toBe(true);
    expect(statics.balance(() => true, () => [-30, 30], [start])!.holds).toBe(false);
  });
});
