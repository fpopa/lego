import { expect, it } from 'vitest';
import { colorName, lengthOf, partName, sizeOf } from '../../src/app/labels.ts';

it.each([
  ['Technic Axle 4', 79, '4'],
  ['Technic Axle 2 Notched', 39, '2'],
  ['Technic Axle 3 with Stop', 59.5, '3'],
  ['Technic Axle 5.5 with Stop Type 1', 110, '5½'],
  ['Technic Beam 15', 298, '15'],
  ['Bar 4L Lightsaber Blade', 80, '4'],
  ['Technic Flex-System Hose 11L (220LDU)', 220, '11'],
])('%s is as long as its number', (name, longest, length) => {
  expect([lengthOf(name, longest), sizeOf(name)]).toEqual([length, undefined]);
});

it.each([
  ['Technic Axle Pin with Friction', 39.5],
  ['Technic Axle Joiner 3L with Two Flat Sides', 60],
  ['Bar 1 x 4 x 2 with Studs', 76],
  // The leaf makes it longer than the bar.
  ['Bar 0.5L with Curved Leaf 2L', 38],
  // Four bricks high, which is not four studs.
  ['Antenna 4H with Flat Top', 96],
])('%s gets no length', (name, longest) => {
  expect(lengthOf(name, longest)).toBeUndefined();
});

it.each([
  ['Brick 2 x 4', '2 × 4'],
  ['Plate 2 x 10', '2 × 10'],
  ['Slope Brick 45 2 x 1', '2 × 1'],
  ['Slope Brick 31 1 x 1 x 0.667', '1 × 1 × ⅔'],
  ['Brick 1 x 2 x 1.667 with Studs on 1 Side', '1 × 2 × 1⅔'],
  ['Technic Beam 9 x 0.5 with 3 Holes', '9 × ½'],
  ['Bracket 1 x 2 - 1 x 4 with Rounded Bottom Corners', '1 × 2 – 1 × 4'],
  ['Minifig Tool Case with 1 x 2 Plate', undefined],
  ['Tyre 10/ 32 x 14', undefined],
  ['~Axle Steel 5 x 100 LDU', undefined],
])('reads the size of %s', (name, size) => {
  expect(sizeOf(name)).toBe(size);
});

it('writes color names out', () => {
  expect([colorName('Trans_Light_Blue'), colorName('Light_Bluish_Grey')]).toEqual(['Transparent Light Blue', 'Light Bluish Grey']);
});

it.each([
  ['Plate  2 x  4', 'Plate 2 × 4'],
  ['~Wheel 11 x 24 with Integral Rubber Tyre', 'Wheel 11 × 24 with Integral Rubber Tyre'],
  ['Wheel Rim 14 x 18 with Holes on Both Sides (Needs Work)', 'Wheel Rim 14 × 18 with Holes on Both Sides'],
])('%s reads as %s', (name, read) => {
  expect(partName(name)).toBe(read);
});
