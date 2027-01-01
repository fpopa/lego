import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import afraid from '../../designs/afraid.ts';
import canal from '../../designs/canal.ts';
import clock from '../../designs/clock.ts';
import dayShift from '../../designs/day-shift.ts';
import lodger from '../../designs/lodger.ts';
import mici from '../../designs/mici.ts';
import robot from '../../designs/robot.ts';
import sewing from '../../designs/sewing.ts';
import steak from '../../designs/steak.ts';
import street from '../../designs/street.ts';
import tooth from '../../designs/tooth.ts';
import tug from '../../designs/tug.ts';
import whale from '../../designs/whale.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Live } from '../../src/design/live.ts';
import { Stock } from '../../src/design/stock.ts';

const library = openLibrary();
const catalog = openCatalog();

test.each([['clock', clock], ['whale', whale], ['canal', canal], ['sewing', sewing], ['robot', robot], ['tooth', tooth], ['tug', tug], ['street', street], ['day-shift', dayShift], ['lodger', lodger], ['afraid', afraid], ['mici', mici], ['steak', steak]] as const)(
  'nothing is told of the %s, and watching it changes no byte of its file', async (name, design) => {
    const { lines } = countPieces(design.sets, catalog, library);
    const stock = new Stock(lines);
    const live = new Live(library, stock);
    const build = runDesign(design, library, stock, live);
    expect(live.troubles).toEqual([]);
    expect(`${JSON.stringify(build)}\n`).toBe(readFileSync(new URL(`../../designs/${name}.json`, import.meta.url), 'utf8'));
  }, 60_000);
