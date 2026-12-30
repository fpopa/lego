/** Minifigures for the builds of LEGO-23, and what they hold. */
import type { Builder, Named, Placed } from '../src/design/builder.ts';
import { add, column, compose, IDENTITY, multiply, scale, type Mat3, type Transform, type Vec3 } from '../src/transform.ts';

export type Wear = readonly [part: string, color: number, yours?: Named];
export interface Outfit { readonly legs: Wear; readonly torso: Wear; readonly face: string; readonly hat?: Wear; /** Degrees by which the head is turned to its left. */ readonly look?: number }

/** Somebody on two studs: the cell and turn of the legs. Gives back the torso. */
export function person(b: Builder, at: { readonly x: number; readonly z: number; readonly level: number; readonly turn?: number }, { legs, torso, face, hat, look = 0 }: Outfit): Placed {
  const low = b.put(legs[0], legs[1], at.x, at.z, { level: at.level, turn: at.turn ?? 0, ...(legs[2] && { yours: legs[2] }) });
  const above = (up: number, turned = 0): Transform => {
    const a = (turned * Math.PI) / 180;
    const spin: Mat3 = [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
    return { position: [low.position[0], low.position[1] - up, low.position[2]], rotation: multiply(low.rotation, spin) };
  };
  const body = b.place(torso[0], torso[1], above(32), { yours: torso[2] });
  b.place(face, 14, above(56, look));
  if (hat) b.place(hat[0], hat[1], above(56, look));
  return body;
}

/** Puts something into a hand. `at` is the place in the thing's own frame that the hand closes around, `along` its axis there. */
export function inHand(b: Builder, body: Placed, side: 1 | -1, part: string, color: number, at: Vec3, along: 'x' | 'y' | 'z', spin = 0): Placed {
  const long = Math.hypot(0.09, 0.5, 0.86);
  const out: Vec3 = [(side * 0.09) / long, 0.5 / long, 0.86 / long];
  const over = Math.hypot(out[0], out[1]);
  const right: Vec3 = [out[1] / over, -out[0] / over, 0];
  const back: Vec3 = [right[1] * out[2] - right[2] * out[1], right[2] * out[0] - right[0] * out[2], right[0] * out[1] - right[1] * out[0]];
  const hand: Mat3 = [right[0], out[0], back[0], right[1], out[1], back[1], right[2], out[2], back[2]];
  const a = (spin * Math.PI) / 180;
  const turned: Mat3 = [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const lay: Mat3 = along === 'y' ? IDENTITY : along === 'x' ? [0, -1, 0, 1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 1, 0, -1, 0];
  const rotation = multiply(multiply(hand, turned), lay);
  const grip = add([side * 25.25, 35.84, -12.74], scale(out, -5.5));
  const [x, y, z] = [0, 1, 2].map((i) => column(rotation, 0)[i]! * at[0] + column(rotation, 1)[i]! * at[1] + column(rotation, 2)[i]! * at[2]) as [number, number, number];
  return b.place(part, color, compose(body, { rotation, position: add(grip, [-x, -y, -z]) }));
}
