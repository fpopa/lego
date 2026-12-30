import { expect, test } from 'vitest';
import { IDENTITY, isRotation, squared, type Mat3 } from '../../src/transform.ts';

test('a rotation put together from rounded numbers becomes a true one, and hardly moves', () => {
  const rounded: Mat3 = [0.87, -0.5, 0, 0.5, 0.87, 0, 0, 0, 1];
  expect(isRotation(rounded)).toBe(false);
  const m = squared(rounded);
  expect(isRotation(m, 1e-12)).toBe(true);
  m.forEach((n, i) => expect(Math.abs(n - rounded[i]!)).toBeLessThan(0.01));
});

test('a true rotation stays as it is', () => {
  expect(squared(IDENTITY)).toEqual(IDENTITY);
});
