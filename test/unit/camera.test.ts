import { describe, expect, it } from 'vitest';
import { between, chooseView, isSame, orbitAround, PAGE_VIEWS, pagesToFit, poseOf, sightScore } from '../../src/app/camera.ts';
import { frame, type View } from '../../src/render/views.ts';
import type { Vec3 } from '../../src/transform.ts';

const [home, left, behind] = PAGE_VIEWS as [View, View, View];
const box = (size: number): Vec3[] =>
  [0, size].flatMap((x) => [0, size].flatMap((y) => [0, size].map((z): Vec3 => [x, y, z])));

describe('chooseView', () => {
  const scores = (list: [View, number][]) => (v: View) => list.find(([w]) => w === v)?.[1] ?? 0;

  it('stays while the new pieces can be seen, even if another side is better', () => {
    expect(chooseView(home, scores([[home, 0.8], [left, 1]]))).toBe(home);
  });
  it('turns to where hidden pieces can be seen', () => {
    expect(chooseView(home, scores([[home, 0.1], [left, 0.5], [behind, 0.9]]))).toBe(behind);
  });
  it('stays when turning would hardly help', () => {
    expect(chooseView(left, scores([[left, 0.3], [home, 0.5]]))).toBe(left);
  });
  it('does not look at other sides when it need not', () => {
    const asked: View[] = [];
    chooseView(home, (v) => (asked.push(v), 1));
    expect(asked).toEqual([home]);
  });
});

describe('sightScore', () => {
  it('is full when half of every piece shows, and drops with each hidden one', () => {
    expect(sightScore([0.5, 0.9])).toBe(1);
    expect(sightScore([1, 0])).toBe(0.5);
    expect(sightScore([])).toBe(1);
  });
});

describe('pagesToFit', () => {
  it('leaves room for later pages as long as the build does not look small', () => {
    const growing = [100, 110, 130, 400, 410].map(box);
    expect(pagesToFit(growing, 0, home, 26, 1.5)).toBe(2);
    expect(pagesToFit(growing, 3, home, 26, 1.5)).toBe(4);
  });
});

describe('orbits', () => {
  const orbit = orbitAround(box(200), home, 26, 1.5);

  it('stand where the framed camera stands', () => {
    const { position } = frame(box(200), home, 26, 1.5);
    poseOf(orbit).position.forEach((v, i) => expect(v).toBeCloseTo(position[i]!, 6));
  });
  it('leave a small thing small', () => {
    expect(orbitAround(box(8), home, 26, 1.5).distance).toBe(orbitAround(box(20), home, 26, 1.5).distance);
  });
  it('turn the short way', () => {
    const a = { ...orbit, azimuth: 350 };
    expect(between(a, { ...orbit, azimuth: 10 }, 0.5).azimuth).toBeCloseTo(360, 6);
    expect(isSame(between(a, orbit, 1), orbit)).toBe(true);
    expect(isSame(a, orbit)).toBe(false);
  });
});
