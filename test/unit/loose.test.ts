import { describe, expect, it } from 'vitest';
import type { Link } from '../../src/checker/connection.ts';
import type { Piece, Scene } from '../../src/checker/scene.ts';
import type { Stages } from '../../src/checker/stages.ts';
import { findLoose } from '../../src/look/loose.ts';

/** Steps as names of pieces, `'a b'`, and what is joined, `'a-b'`. Only what the search reads is there. */
function stages(steps: readonly string[], joined: string, assembly?: string): Stages {
  const names = steps.map((s) => s.split(' '));
  const pieces = names.flat().map((path, index) => ({ path, index }) as Piece);
  const find = (path: string): Piece => pieces.find((p) => p.path === path)!;
  const links = joined.split(' ').map((l) => l.split('-')).map(([a, b]) => ({ a: find(a!), b: find(b!), basis: 'described', how: 'stud in hole' }) satisfies Link);
  return { ...(assembly !== undefined && { assembly }), scene: { pieces } as unknown as Scene, links, steps: names.map((s, step) => s.map((path) => ({ path, step, pieces: [find(path)] }))) };
}

/** As "first step to last step: pieces beside how many, joined by", steps counted from 1. */
const told = (...all: Stages[]): string[] =>
  findLoose(all).map((l) => `${l.assembly ?? 'build'} ${l.from + 1}-${l.to + 1}: ${l.pieces.map((p) => p.path).join(' ')} beside ${l.others}, ${l.joinedBy?.path}`);

describe('what lies loose beside the rest', () => {
  // A left half of six pieces, a right one of five, and a bar over both.
  const halves = 'a-b b-c c-d d-e e-f v-w w-x x-y y-z';

  it('names the smaller half once for the whole run of steps, with what joins it', () => {
    expect(told(stages(['a b c v', 'd w x', 'e f y z', 'bar'], `${halves} f-bar z-bar`, 'grill'))).toEqual(['grill 1-3: v w x y z beside 6, bar']);
  });

  it('counts from the step in which there is something to lie beside', () => {
    expect(told(stages(['a b c', 'd e f', 'v', 'w x', 'y z', 'bar'], `${halves} f-bar z-bar`))).toEqual(['build 3-5: v w x y z beside 6, bar']);
  });

  it('names a piece that holds both, not one that only sits on the loose half', () => {
    expect(told(stages(['a b c v', 'd w x', 'e f y z', 'top bar'], `${halves} z-top f-bar z-bar`))).toEqual(['build 1-3: v w x y z beside 6, bar']);
  });

  it('is silent when the next steps join the half, however large it is', () => {
    expect(told(stages(['a b c d e f v w x y z', 'bar'], `${halves} f-bar z-bar`))).toEqual([]);
    expect(told(stages(['a b c v w', 'd e f x y z', 'bar'], `${halves} f-bar z-bar`))).toEqual([]);
  });

  it('is silent about feet of a first step, and about a few pieces that wait for the next layer', () => {
    expect(told(stages(['p q r s', 'plate'], 'p-plate q-plate r-plate s-plate'))).toEqual([]);
    expect(told(stages(['a b c v', 'd w x', 'e f y', 'top', 'bar'], 'a-b b-c c-d d-e e-f v-w w-x x-y y-bar f-bar f-top'))).toEqual([]);
  });

  it('names even one piece that waits for five steps', () => {
    expect(told(stages(['a v', 'b', 'c', 'd', 'e', 'bar'], 'a-b b-c c-d d-e e-bar v-bar'))).toEqual(['build 1-5: v beside 5, bar']);
  });

  it('says it of an assembly whose halves only the rest of the build joins, and leaves the build itself to the connection rule', () => {
    const steps = ['a b c v', 'd w x', 'e f y z'];
    expect(told(stages(steps, halves, 'grill'))).toEqual(['grill 1-3: v w x y z beside 6, undefined']);
    expect(told(stages(steps, halves))).toEqual([]);
  });

  it('takes what only may hold for loose, as the order rule does, and a sub-assembly for one', () => {
    const one = stages(['a b c v', 'd w x', 'e f y z', 'bar'], `${halves} f-bar z-bar a-v`);
    const maybe = one.links.map((l) => (l.a.path === 'a' && l.b.path === 'v' ? { ...l, basis: 'possible' as const } : l));
    expect(told(one)).toEqual([]);
    expect(told({ ...one, links: maybe })).toHaveLength(1);
    const pieces = one.steps[0]!.flatMap((item) => item.pieces);
    expect(told({ ...one, links: maybe, steps: [[{ path: 'both', step: 0, pieces }], ...one.steps.slice(1)] })).toEqual([]);
  });

  it('puts the longest first', () => {
    const short = stages(['a b c v', 'd w x', 'e f y z', 'bar'], `${halves} f-bar z-bar`, 'short');
    const long = stages(['a v', 'b', 'c', 'd', 'e', 'bar'], 'a-b b-c c-d d-e e-bar v-bar', 'long');
    expect(told(short, long).map((t) => t.split(' ')[0])).toEqual(['long', 'short']);
  });
});
