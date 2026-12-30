/** Small vector and matrix helpers. Plain arrays, so results can go straight into JSON. */

export type Vec3 = readonly [number, number, number];
/** 3x3 matrix, row by row: x' = m[0]*x + m[1]*y + m[2]*z, and so on. The order LDraw uses. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
/** Turn (or, for LDraw sub-files, any linear map), then move. */
export interface Transform {
  readonly position: Vec3;
  readonly rotation: Mat3;
}

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const ORIGIN: Transform = { position: [0, 0, 0], rotation: IDENTITY };

export function turn(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

export function multiply(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

export function determinant(m: Mat3): number {
  return (
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6])
  );
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scale(v: Vec3, by: number): Vec3 {
  return [v[0] * by, v[1] * by, v[2] * by];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function length(v: Vec3): number {
  return Math.sqrt(dot(v, v));
}

export function column(m: Mat3, i: 0 | 1 | 2): Vec3 {
  return [m[i], m[(i + 3) as 3 | 4 | 5], m[(i + 6) as 6 | 7 | 8]];
}

/** Where a point given in the inner frame lies in the outer one. */
export function applyTransform(t: Transform, v: Vec3): Vec3 {
  return add(turn(t.rotation, v), t.position);
}

/** The transform that does `inner` first, then `outer`. */
export function compose(outer: Transform, inner: Transform): Transform {
  return {
    position: applyTransform(outer, inner.position),
    rotation: multiply(outer.rotation, inner.rotation),
  };
}

/** True when the matrix only turns: no scaling, no shear, no mirroring. */
export function isRotation(m: Mat3, tolerance = 1e-4): boolean {
  const [x, y, z] = [column(m, 0), column(m, 1), column(m, 2)];
  return (
    Math.abs(dot(x, x) - 1) <= tolerance &&
    Math.abs(dot(y, y) - 1) <= tolerance &&
    Math.abs(dot(z, z) - 1) <= tolerance &&
    Math.abs(dot(x, y)) <= tolerance &&
    Math.abs(dot(y, z)) <= tolerance &&
    Math.abs(dot(x, z)) <= tolerance &&
    determinant(m) > 0
  );
}

/** The nearest rotation, near enough, for one put together from numbers that were rounded in a file. */
export function squared(m: Mat3): Mat3 {
  const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));
  const x = unit(column(m, 0));
  const y = unit(add(column(m, 1), scale(x, -dot(x, column(m, 1)))));
  const z: Vec3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
