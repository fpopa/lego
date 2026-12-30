/*
 * SPDX-License-Identifier: CC-BY-SA-4.0
 *
 * This file is not under the MIT license of the rest. It adapts the LDCad Shadow Library by Roland Melkert and
 * contributors, https://github.com/RolandMelkert/LDCadShadowLibrary, which is under the Creative Commons
 * Attribution-ShareAlike 4.0 International license, https://creativecommons.org/licenses/by-sa/4.0/, and so is this file.
 *
 * Taken over, with changes:
 * - `trackEnd`, the ends of a train track, from s/53400s03.dat and s/53400s04.dat (Roland Melkert): moved along x.
 * - the second window of 73878, from s/73878s01.dat (Philippe Hurbain): mirrored.
 */
/**
 * Connection points that the LDCad shadow library lacks or has wrong, for the parts of the sets this project was
 * made with. Read after the shadow file of the same name. All but the two named above were worked out from the parts'
 * own drawings in LDraw. How, and what counts as a hole: docs/connections.md.
 */
import type { Vec3 } from '../transform.ts';

export interface OwnConnections {
  /** Removes the shapes that start here: described, but the part does not grip there. */
  readonly drop?: readonly Vec3[];
  /** Lines in the shadow library's notation. */
  readonly add?: string;
}

/** What a part is for when it does not hold a build together by itself. */
export interface PartNote {
  readonly is:
    | /** Goes on or in one of `with`, and is of no use elsewhere. */ 'accessory'
    | /** Has studs on top and nothing that grips below: only the bottom of a build, or a lid's end. */ 'top only';
  /** Parts it goes with, by LDraw id. */
  readonly with?: readonly string[];
  readonly why: string;
}

const CYL = '0 !LDCAD SNAP_CYL';
const GEN = '0 !LDCAD SNAP_GEN';
const SPH = '0 !LDCAD SNAP_SPH';

/** Holes for studs, open at the bottom of the part. `where` is a pos and, for several, a grid. */
const studHoles = (...where: string[]): string =>
  where.map((w) => `${CYL} [gender=F] [caps=one] [secs=R 6 4] ${w}`).join('\n');

/** A tyre around its rim. Their radius and width differ from tyre to tyre, so each has its own group. */
const tyre = (id: string, gender: 'M' | 'F', z = 0): string =>
  `${GEN} [group=tyre-${id}] [gender=${gender}] [bounding=cyl 10 10] [pos=0 0 ${z}] [ori=1 0 0 0 0 -1 0 1 0]`;

/** Two halves that turn around the x axis: a visor on its helmet, a trigger in its blaster. */
const pivot = (group: string, gender: 'M' | 'F', pos: string): string =>
  `${GEN} [group=${group}] [gender=${gender}] [bounding=cyl 3 10] [pos=${pos}] [ori=0 1 0 -1 0 0 0 0 1]`;

/** A track's end, as the shadow library describes 53400's: the peg and the notch side by side. */
const trackEnd = (x: number, side: 1 | -1): string => {
  const turned = '[ori=-1 0 0 0 1 0 0 0 -1]';
  const [atPlus, atMinus] = side === -1 ? ['M', 'F'] : ['F', 'M'];
  return [
    `${GEN} [group=traintrk] [gender=${atPlus}] [bounding=cyl 30 4] [pos=${x} 4 20]`,
    `${GEN} [group=traintrk] [gender=${atMinus}] [bounding=cyl 30 4] [pos=${x} 4 -20] ${turned}`,
  ].join('\n');
};

const OWN: Record<string, OwnConnections> = {
  // Plates and tiles
  '1745.dat': { add: studHoles('[pos=0 8 0] [grid=C 2 1 20 0]') },
  '40687.dat': { add: studHoles('[pos=0 8 0] [grid=C 2 C 2 20 20]') }, // Flat below the pins: four, not eight.
  '43722a.dat': { add: studHoles('[pos=10 8 0] [grid=1 C 3 0 20]', '[pos=-10 8 20]') },
  '43723a.dat': { add: studHoles('[pos=-10 8 0] [grid=1 C 3 0 20]', '[pos=10 8 20]') },
  '5175.dat': { add: studHoles('[pos=0 8 10] [grid=C 4 C 2 20 20]') },
  '65700.dat': { add: studHoles('[pos=0 8 0] [grid=C 2 C 2 20 20]') },
  '65886.dat': { add: studHoles('[pos=0 8 0] [grid=C 2 C 3 20 20]') },
  '6805.dat': { add: studHoles('[pos=0 8 0] [grid=C 2 C 2 20 20]') },
  '69754.dat': {
    add: [studHoles('[pos=0 8 0] [grid=1 C 2 0 20]'), pivot('trigger-69755', 'F', '0 -16.5 -25.3')].join('\n'),
  },
  // Road plates: a border and cross bars two studs wide around open squares of five by five.
  '69958.dat': {
    add: studHoles(
      '[pos=0 16 -140] [grid=C 16 C 2 20 20]',
      '[pos=0 16 0] [grid=C 16 C 2 20 20]',
      '[pos=0 16 140] [grid=C 16 C 2 20 20]',
      ...[-140, 0, 140].flatMap((x) => [-70, 70].map((z) => `[pos=${x} 16 ${z}] [grid=C 2 C 5 20 20]`)),
    ),
  },
  '71772p01.dat': {
    add: studHoles(
      '[pos=0 16 -60] [grid=C 16 C 2 20 20]',
      '[pos=0 16 60] [grid=C 16 C 2 20 20]',
      ...[-140, 0, 140].map((x) => `[pos=${x} 16 0] [grid=C 2 C 4 20 20]`),
    ),
  },

  // Bricks and slopes
  '3065p06.dat': { add: studHoles('[pos=0 24 0] [grid=C 2 1 20 0]') },
  '3668.dat': { add: studHoles('[pos=0 32 0] [grid=C 6 C 2 20 20]') },
  '45677.dat': { drop: [[-10, 8, -20], [10, 8, -20]] },
  '52031.dat': { drop: [[-30, 8, -20], [-10, 8, -20], [10, 8, -20], [30, 8, -20]] },
  '5907.dat': { add: studHoles('[pos=0 40 -20]', '[pos=0 16 0]') },
  '64225.dat': { drop: [[-30, 24, 0], [30, 24, 0]] },
  '7133.dat': { add: studHoles('[pos=0 24 0] [grid=C 2 1 20 0]') },
  '7134.dat': { add: studHoles('[pos=0 24 0] [grid=C 2 1 20 0]') },
  '71771.dat': { add: studHoles('[pos=0 16 -50] [grid=C 8 C 4 20 20]', '[pos=0 8 0] [grid=C 4 1 20 0]') },
  '7835.dat': { add: studHoles('[grid=C 4 1 20 0]') },
  '84954.dat': { drop: [[-30, 72, -20], [30, 72, -20]] },
  '93604.dat': { drop: [[-10, 8, -20], [10, 8, -20]] },

  // Technic, bars and clips
  '3171.dat': { add: '0 !LDCAD SNAP_CLP [radius=4] [length=8] [center=true] [ori=0 1 0 -1 0 0 0 0 1]' },
  '4586.dat': {
    add: `${CYL} [gender=F] [caps=none] [secs=R 8 2 R 6 6 R 8 2] [center=true] [slide=true] [grid=1 C 3 0 80]`,
  },
  '53923.dat': {
    add: '0 !LDCAD SNAP_FGR [group=lckHng] [genderOfs=M] [seq=8] [center=true] [pos=0 0 -10] [ori=0 -1 0 1 0 0 0 0 1]',
  },
  'u9531b.dat': { add: `${CYL} [gender=M] [caps=one] [secs=R 4 80.5] [pos=0 -5 0] [slide=true]` },

  // Wheels: 34337 to 6014b are rims, the rest tyres.
  '34337.dat': { add: tyre('87414', 'M') },
  '42610.dat': { add: [tyre('50951', 'M'), tyre('92409', 'M')].join('\n') },
  '55981.dat': { add: [tyre('58090', 'M'), tyre('92402', 'M')].join('\n') },
  '56903.dat': { add: tyre('61254', 'M') },
  '93594.dat': { add: [tyre('50951', 'M'), tyre('92409', 'M')].join('\n') },
  '11208.dat': { add: tyre('11209', 'M') },
  '6014b.dat': {
    // A wheel's pin goes in from the back, and its thicker end snaps in behind the narrow ring.
    add: [
      `${CYL} [gender=F] [caps=one] [secs=R 4 9 R 4.4 6] [pos=0 0 8] [ori=1 0 0 0 0 -1 0 1 0]`,
      tyre('56890', 'M', -6),
    ].join('\n'),
  },
  ...Object.fromEntries(
    ['11209', '50951', '56890', '58090', '61254', '87414', '92402', '92409'].map((id) => [
      `${id}.dat`,
      { add: tyre(id, 'F') },
    ]),
  ),

  // Trains
  '2878.dat': { add: `${SPH} [group=bogie-wheel] [gender=F] [radius=3] [pos=0 34 0] [grid=C 2 1 111.5 0]` },
  '29084.dat': {
    // Two of them couple face to face, whichever way up the magnets are.
    add: [
      studHoles('[pos=0 8 0] [grid=C 2 C 2 20 20]'),
      `${GEN} [group=magnet-29084] [gender=M] [bounding=cyl 10 1] [pos=0 16 -70]`,
      `${GEN} [group=magnet-29084] [gender=F] [bounding=cyl 10 1] [pos=0 16 -70]`,
    ].join('\n'),
  },
  '57877.dat': {
    add: `${CYL} [gender=M] [caps=two] [secs=R 2.5 100] [center=true] [slide=true] [ori=0 1 0 -1 0 0 0 0 1]`,
  },
  '57878.dat': {
    // The axle goes in from behind; the cone on the front turns in the bogie.
    add: [
      `${CYL} [gender=F] [caps=one] [secs=R 2.5 8] [pos=0 0 8] [ori=1 0 0 0 0 -1 0 1 0]`,
      `${SPH} [group=bogie-wheel] [gender=M] [radius=3] [pos=0 0 -5.75]`,
    ].join('\n'),
  },
  's/53400s01.dat': { add: studHoles(...sleeper()) },
  's/53400s03.dat': { add: studHoles('[pos=10 8 0] [grid=1 C 8 0 20]') },
  's/53400s04.dat': { add: studHoles('[pos=-10 8 0] [grid=1 C 8 0 20]') },
  's/53401s01.dat': { add: studHoles(...sleeper()) },
  's/53401s02.dat': { add: [studHoles('[pos=10 8 0] [grid=1 C 8 0 20]'), trackEnd(0, -1)].join('\n') },
  '88492.dat': { add: [studHoles(...flexibleTrack(-30)), trackEnd(-40, -1)].join('\n') },
  '88493.dat': { add: [studHoles(...flexibleTrack(30)), trackEnd(40, 1)].join('\n') },

  // Glass, minifigures and other
  '13756.dat': { add: `${GEN} [group=glass-13756] [gender=M] [bounding=box 60 19 20] [pos=0 21 -10]` },
  '13760.dat': { add: `${GEN} [group=glass-13756] [gender=F] [bounding=box 60 19 20] [pos=0 21 -10]` },
  '2447b.dat': { add: pivot('visor-2447', 'M', '0 0 0') },
  '30124b.dat': {
    add: [`${CYL} [gender=F] [caps=one] [secs=R 6 5.375]`, pivot('visor-2447', 'F', '0 7.94 0.69')].join('\n'),
  },
  '30248.dat': { add: studHoles('[pos=0 32 10] [grid=C 2 C 10 100 20]') }, // The groove under each skid.
  '30395.dat': { add: `${SPH} [gender=M] [radius=8]` },
  '69755.dat': { add: pivot('trigger-69755', 'M', '0 0 0') },
  '73878.dat': {
    // The second of its two windows. The drawing's own header places both; the shadow library has the first.
    add: `${GEN} [group=win-1-2-2] [gender=F] [bounding=box 16.5 17.5 2] [match=group] [pos=48.5037 21.5 -20.0907] [ori=0.37460659 0 -0.92718385 0 1 0 0.92718385 0 0.37460659]`,
  },
  '92590.dat': { add: `${CYL} [gender=F] [caps=none] [secs=R 6 2]` }, // The ring around the neck.
};

/** Under a sleeper: two rows of studs fit at each end, and none in the middle. */
function sleeper(): string[] {
  return ['[pos=0 8 0] [grid=C 2 C 2 20 140]', '[pos=0 8 0] [grid=C 2 C 2 20 60]'];
}

function flexibleTrack(x: number): string[] {
  return [`[pos=${x} 8 0] [grid=1 C 2 0 140]`, `[pos=${x} 8 0] [grid=1 C 4 0 20]`];
}

const tyreNote = (...rims: string[]): PartNote => ({ is: 'accessory', with: rims, why: 'A tyre: it goes around a rim' });

const NOTES: Record<string, PartNote> = {
  '11209': tyreNote('11208'),
  '50951': tyreNote('42610', '93594'),
  '56890': tyreNote('6014b'),
  '58090': tyreNote('55981'),
  '61254': tyreNote('56903'),
  '87414': tyreNote('34337'),
  '92402': tyreNote('55981'),
  '92409': tyreNote('42610', '93594'),
  '13756': { is: 'accessory', with: ['13760'], why: 'The glass of a windscreen frame' },
  '2447b': { is: 'accessory', with: ['30124b'], why: 'The visor of a helmet' },
  '69755': { is: 'accessory', with: ['69754'], why: 'The trigger of a blaster' },
  '57877': { is: 'accessory', with: ['57878'], why: 'The steel axle between two train wheels' },
  '57878': { is: 'accessory', with: ['57877', '2878'], why: 'A train wheel: it turns in a bogie' },
  '11203': { is: 'top only', why: 'An inverted tile: smooth below' },
  '2654a': { is: 'top only', why: 'A round slide: smooth below' },
  '3811': { is: 'top only', why: 'A baseplate: it lies on the table' },
};

export function ownConnections(file: string): OwnConnections | undefined {
  return Object.hasOwn(OWN, file) ? OWN[file] : undefined;
}

export function ownNote(id: string): PartNote | undefined {
  return Object.hasOwn(NOTES, id) ? NOTES[id] : undefined;
}

/** For tests: every file and part named above. */
export const OWN_FILES: readonly string[] = Object.keys(OWN);
export const NOTED_PARTS: readonly string[] = Object.keys(NOTES);
