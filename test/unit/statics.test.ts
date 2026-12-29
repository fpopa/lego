import { beforeAll, describe, expect, it } from 'vitest';
import { loadSolver, type Solver } from '../../src/checker/solver.ts';
import { GROUND, Statics, type Body, type Force, type Range } from '../../src/checker/statics.ts';
import type { Vec3 } from '../../src/transform.ts';

let open: Solver;
beforeAll(async () => void (open = await loadSolver()));

type Case = readonly [force: Force, range: Range];
const UP: Vec3 = [0, -1, 0];
/** A foot on the table: it pushes and never pulls. */
const foot = (b: number, x: number, z = 0): Case => [{ a: GROUND, b, at: [x, 0, z], way: UP }, [0, Infinity]];

function balance(bodies: readonly Body[], cases: readonly Case[]) {
  const statics = new Statics(bodies, cases.map(([f]) => f), open);
  const answer = statics.balance(() => true, (j) => cases[j]![1])!;
  statics.close();
  return answer;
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
    statics.close();
  });
});
