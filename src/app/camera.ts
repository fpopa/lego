/** Decides where the camera stands on each page, so that it moves only when that helps. */
import { dot, type Vec3 } from '../transform.ts';
import { axes, frame, type CameraPose, type View } from '../render/views.ts';

/** From above, like a booklet, so that studs can be seen. The first one is where a page starts. */
export const PAGE_VIEWS: readonly View[] = [
  { azimuth: 35, elevation: 30 },
  { azimuth: -35, elevation: 30 },
  { azimuth: 145, elevation: 30 },
  { azimuth: 215, elevation: 30 },
  // From below, for what goes on underneath.
  { azimuth: 35, elevation: -28 },
];

/** A new piece counts as well seen when this share of it is in view. */
const WELL_SEEN = 0.5;
/** Another side has to be better by this much. */
const WORTH_TURNING = 0.25;
/** The camera moves closer or away so that what is built takes at least this much of its room. */
const FILLED = 0.6;

/**
 * How well a page's new pieces can be seen, between 0 and 1, from the share of each that is in view.
 * One hidden piece is as bad as it is among few: the average is over the pieces.
 */
export function sightScore(shares: readonly number[]): number {
  if (shares.length === 0) return 1;
  return shares.reduce((sum, s) => sum + Math.min(1, s / WELL_SEEN), 0) / shares.length;
}

/** The side to show a page from, given the side of the page before. */
export function chooseView(current: View, score: (view: View) => number): View {
  const now = score(current);
  if (now > 1 - WORTH_TURNING) return current;
  let [best, bestScore] = [current, now + WORTH_TURNING];
  for (const view of PAGE_VIEWS) {
    if (view === current) continue;
    const s = score(view);
    if (s > bestScore) [best, bestScore] = [view, s];
  }
  return best;
}

/**
 * How many pages ahead to leave room for, from `page` on. `corners[i]` are the corners of all that is
 * built after page i. The more room, the longer the camera can stay; but the build must not look small.
 */
export function pagesToFit(corners: readonly (readonly Vec3[])[], page: number, view: View, fov: number, aspect: number): number {
  const size = (i: number): number => distanceTo(corners[i]!, frame(corners[i]!, view, fov, aspect), view);
  const now = size(page);
  let last = page;
  while (last + 1 < corners.length && now >= FILLED * size(last + 1)) last++;
  return last;
}

/** From the camera to the middle of the points, along the line of sight. */
export function distanceTo(points: readonly Vec3[], pose: CameraPose, view: View): number {
  const { back } = axes(view);
  let [near, far] = [Infinity, -Infinity];
  for (const p of points) {
    near = Math.min(near, dot(p, back));
    far = Math.max(far, dot(p, back));
  }
  return dot(pose.position, back) - (near + far) / 2;
}

/** A camera that turns around a point. */
export interface Orbit extends View {
  readonly target: Vec3;
  readonly distance: number;
}

/** A small thing is not blown up to fill the screen: at least this much would fit, in LDU. */
const LEAST_ROOM = 120;

/** The camera that shows all the points, turning around their middle. */
export function orbitAround(points: readonly Vec3[], view: View, fov: number, aspect: number): Orbit {
  const pose = frame(points, view, fov, aspect);
  const fitting = distanceTo(points, pose, view);
  const least = LEAST_ROOM / 2 / Math.tan((fov * Math.PI) / 360) / Math.min(1, aspect);
  const target = [0, 1, 2].map((i) => pose.position[i]! - pose.back[i]! * fitting) as unknown as Vec3;
  return { azimuth: view.azimuth, elevation: view.elevation, target, distance: Math.max(fitting, least) };
}

export function poseOf(orbit: Orbit): CameraPose {
  const own = axes(orbit);
  const position = [0, 1, 2].map((i) => orbit.target[i]! + own.back[i]! * orbit.distance) as unknown as Vec3;
  return { position, ...own };
}

/** Part of the way from one camera to another, the short way around. */
export function between(a: Orbit, b: Orbit, share: number): Orbit {
  const turn = ((((b.azimuth - a.azimuth) % 360) + 540) % 360) - 180;
  const mix = (from: number, to: number): number => from + (to - from) * share;
  return {
    azimuth: a.azimuth + turn * share,
    elevation: mix(a.elevation, b.elevation),
    distance: Math.exp(mix(Math.log(a.distance), Math.log(b.distance))),
    target: [0, 1, 2].map((i) => mix(a.target[i]!, b.target[i]!)) as unknown as Vec3,
  };
}

export function isSame(a: Orbit, b: Orbit): boolean {
  const near = (x: number, y: number): boolean => Math.abs(x - y) < 0.01;
  const turn = Math.abs(((((b.azimuth - a.azimuth) % 360) + 540) % 360) - 180);
  return turn < 0.01 && near(a.elevation, b.elevation) && near(a.distance, b.distance) && a.target.every((t, i) => near(t, b.target[i]!));
}
