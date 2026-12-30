import type { Builder } from '../../src/design/builder.ts';

/** A minifigure for a sketch: only its colors count. `x`, `z` name the corner of its two studs. */
export function somebody(b: Builder, x: number, z: number, level: number, [legs, torso]: readonly [number, number], turn = 0, face = '3626cp79', hat?: readonly [string, number]): void {
  const low = b.put('73200b-f1', legs, x, z, { level, turn });
  const above = (y: number) => ({ ...low, position: [low.position[0], low.position[1] - y, low.position[2]] as const });
  b.place('76382', torso, above(32));
  b.place(face, 14, above(56));
  if (hat) b.place(hat[0], hat[1], above(56));
}
