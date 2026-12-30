/** Where the camera stands. No three.js here, so it can be tested and used by itself. */
import { dot, type Vec3 } from '../transform.ts';

/**
 * Degrees. Azimuth 0 looks at the build's front (the side facing -z) and grows as the camera walks
 * to its own right, toward +x. Elevation 90 looks straight down, -90 straight up.
 */
export interface View {
  readonly azimuth: number;
  readonly elevation: number;
}

export const VIEWS = {
  hero: { azimuth: 35, elevation: 24 },
  front: { azimuth: 0, elevation: 8 },
  right: { azimuth: 90, elevation: 8 },
  back: { azimuth: 180, elevation: 8 },
  left: { azimuth: 270, elevation: 8 },
  'hero-back': { azimuth: 215, elevation: 24 },
  top: { azimuth: 0, elevation: 90 },
  bottom: { azimuth: 0, elevation: -90 },
} as const satisfies Record<string, View>;

export type ViewName = keyof typeof VIEWS;

/** The sides on a contact sheet, in reading order. */
export const SHEET_VIEWS: readonly ViewName[] = ['hero', 'front', 'right', 'hero-back', 'back', 'top'];

/** A camera in the scene's frame, where y is up: right, up and back are its own axes. */
export interface CameraPose {
  readonly position: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly back: Vec3;
}

/** The camera's own axes when it looks from there. */
export function axes(view: View): Omit<CameraPose, 'position'> {
  const [az, el] = [(view.azimuth * Math.PI) / 180, (view.elevation * Math.PI) / 180];
  return {
    right: [Math.cos(az), 0, -Math.sin(az)],
    up: [-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)],
    back: [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)],
  };
}

/** Room around a build, as a factor. */
export const MARGIN = 1.12;

/** The closest camera that has all the points in the picture, with them centered. */
export function frame(points: readonly Vec3[], view: View, fovDegrees: number, aspect: number, margin = MARGIN): CameraPose {
  const { right, up, back } = axes(view);
  const tanY = Math.tan((fovDegrees * Math.PI) / 360) / margin;
  // Along each picture axis, the two outermost sight lines fix the middle and the distance.
  const fit = (axis: Vec3, tan: number): { middle: number; distance: number } => {
    let [high, low] = [-Infinity, Infinity];
    for (const p of points) {
      high = Math.max(high, dot(p, axis) + dot(p, back) * tan);
      low = Math.min(low, dot(p, axis) - dot(p, back) * tan);
    }
    return { middle: (high + low) / 2, distance: (high - low) / 2 / tan };
  };
  const x = fit(right, tanY * aspect);
  const y = fit(up, tanY);
  const d = Math.max(x.distance, y.distance);
  const position = [0, 1, 2].map((i) => right[i]! * x.middle + up[i]! * y.middle + back[i]! * d);
  return { position: position as unknown as Vec3, right, up, back };
}
