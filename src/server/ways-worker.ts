/** Works out the ways in of the build it is given, in a thread of its own. Node only. */
import { parentPort, workerData } from 'node:worker_threads';
import { waysIn } from '../checker/check.ts';
import { openLibrary } from '../data/folder.ts';
import type { Build } from '../format/build.ts';

parentPort!.postMessage(JSON.stringify(waysIn(workerData as Build, openLibrary())));
