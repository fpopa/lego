/** What the parts box says about a part besides its picture, read from LDraw's names. */

/** Rods look alike in every length. Joiners and pins with "Axle" in their name are something else. */
const ROD = /^(?:Technic Axle(?: Flexible)?|Technic Beam|Technic Flex-System Hose|Bar)\s+(\d+(?:\.\d+)?)(?!\s*x|[\d.])/;
/** LDU. Rods are up to this much off: an axle is a hair shorter, and one with a stop a bit longer. */
const LOOSE = 5;
const SIZE = /\d+(?:\.\d+)?(?:\s*x\s*\d+(?:\.\d+)?){1,2}/g;
/** Their numbers are not in studs. */
const OTHER_UNITS = /^~|^(?:Tyre|Wheel)\b/;
const THIRDS: readonly [string, string][] = [['.333', '⅓'], ['.667', '⅔'], ['.5', '½']];

/**
 * How long an axle, bar, beam or hose is, in studs: "4", "5½". An axle as long as 4 studs is a 4.
 * Nothing when the part as a whole, `longest` LDU, is longer than its name says, as for a bar with a
 * blade on it: that number would mislead someone who measures.
 */
export function lengthOf(name: string, longest: number): string | undefined {
  const length = ROD.exec(name)?.[1];
  return length !== undefined && Math.abs(Number(length) * 20 - longest) <= LOOSE ? fraction(length) : undefined;
}

/** The size of a brick, plate and the like, in studs: "2 × 4", "1 × 2 × ⅔". */
export function sizeOf(name: string): string | undefined {
  if (OTHER_UNITS.test(name) || ROD.test(name)) return undefined;
  // What follows "with" is on the part, and has sizes of its own. A bracket has two: "1 x  2 -  1 x  4".
  const sizes = name.split(/ with(?:out)? /)[0]!.match(SIZE) ?? [];
  return sizes.map((size) => size.split('x').map((n) => fraction(n.trim())).join(' × ')).join(' – ') || undefined;
}

/** LDraw's name as one reads it: "Plate  2 x  4" is "Plate 2 × 4". Its marks for its own authors go. */
export function partName(name: string): string {
  return name.replace(/^[~=_]+/, '').replace(/\s*\((?:Needs Work|Obsolete)\)/, '').replace(/\s+/g, ' ').replace(/(\d) x (?=\d)/g, '$1 × ');
}

/** "Trans_Light_Blue" is "Transparent Light Blue". */
export function colorName(name: string): string {
  return name.replaceAll('_', ' ').replace(/^Trans /, 'Transparent ');
}

function fraction(n: string): string {
  const [end, sign] = THIRDS.find(([end]) => n.endsWith(end)) ?? ['', ''];
  const whole = n.slice(0, n.length - end.length);
  return (whole === '0' && sign !== '' ? '' : whole) + sign;
}
