import { describe, expect, it } from 'vitest';
import { frame, VIEWS, type View } from '../../src/render/views.ts';
import { dot, type Vec3 } from '../../src/transform.ts';

const box = [-50, 30].flatMap((x) => [0, 120].flatMap((y) => [-20, 90].map((z): Vec3 => [x, y, z])));
const FOV = 26;

/** Where points land in the picture, -1 to 1 both ways. */
function project(view: View, aspect: number): [number, number][] {
  const c = frame(box, view, FOV, aspect, 1);
  const tan = Math.tan((FOV * Math.PI) / 360);
  return box.map((p) => {
    const d: Vec3 = [p[0] - c.position[0], p[1] - c.position[1], p[2] - c.position[2]];
    const depth = -dot(d, c.back);
    expect(depth).toBeGreaterThan(0);
    return [dot(d, c.right) / depth / tan / aspect, dot(d, c.up) / depth / tan];
  });
}

describe('frame', () => {
  it.each([...Object.entries(VIEWS), ['free', { azimuth: -130, elevation: -35 }] as const])('fills the picture, and cuts nothing off, from %s', (_, view) => {
    for (const aspect of [0.6, 1, 2]) {
      const at = project(view, aspect);
      const spans = [0, 1].map((i) => {
        const v = at.map((p) => p[i]!);
        return { from: Math.min(...v), to: Math.max(...v) };
      });
      const [tight, loose] = spans.sort((a, b) => b.to - b.from - (a.to - a.from)) as [(typeof spans)[0], (typeof spans)[0]];
      // One direction decides how close the camera can come: there it touches both borders.
      expect(tight.from).toBeCloseTo(-1);
      expect(tight.to).toBeCloseTo(1);
      expect(Math.abs(loose.from + loose.to)).toBeLessThan(0.15);
      expect(Math.max(-loose.from, loose.to)).toBeLessThanOrEqual(1);
    }
  });

  it('sees the front from the front, with the right side on the right', () => {
    // The scene has the build's front at +z.
    const { back, right } = frame(box, { azimuth: 0, elevation: 0 }, FOV, 1);
    expect(back[2]).toBe(1);
    expect(right[0]).toBe(1);
    expect(frame(box, VIEWS.right, FOV, 1).back[0]).toBeGreaterThan(0.9);
    expect(frame(box, VIEWS.top, FOV, 1).back[1]).toBeCloseTo(1);
  });
});
