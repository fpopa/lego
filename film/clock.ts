/** A page on a clock of its own: nothing in it moves until it is told how much time has gone by. */
import type { Page } from 'puppeteer-core';

declare global {
  var advance: (ms: number, finished: boolean) => { more: boolean; reads: number };
}

/** For the pages that this tab opens from now on. */
export async function stopClock(page: Page): Promise<void> {
  await page.evaluateOnNewDocument(() => {
    let now = 1000;
    let leap = 0;
    let calls = 0;
    let last = 0;
    const wanted = new Map<number, FrameRequestCallback>();
    performance.now = () => now + leap * calls++;
    window.requestAnimationFrame = (draw) => {
      wanted.set(++last, draw);
      return last;
    };
    window.cancelAnimationFrame = (id) => void wanted.delete(id);
    globalThis.advance = (ms, finished) => {
      now += ms;
      calls = 0;
      // The viewer draws a rough picture while something moves, and a good one 140 ms later. When the clock leaps
      // each time it is read within a frame, every frame is the good one. What moves is read first, before any leap.
      leap = finished ? 150 : 0;
      const all = [...wanted.values()];
      wanted.clear();
      for (const draw of all) draw(now);
      leap = 0;
      return { more: wanted.size > 0, reads: calls };
    };
  });
}

/**
 * Lets time go by, and draws one frame. For a finished one, something has to move in it: otherwise the viewer times its
 * own drawing, takes the leap for slowness, and draws every later frame with less care. `more`: it wants to draw again.
 * `reads`: how often it looked at the clock.
 */
export const advance = (page: Page, ms: number, finished = true): Promise<{ more: boolean; reads: number }> => page.evaluate((m, f) => globalThis.advance(m, f), ms, finished);

/** Until nothing moves and the picture is finished. */
export async function settle(page: Page): Promise<void> {
  for (let i = 0; i < 600; i++) if (!(await advance(page, 300, false)).more) return;
  throw new Error(`${page.url()} does not come to rest`);
}

/** What moves on a page of the viewer. */
export interface Moves {
  readonly camera: boolean;
  readonly pieces: boolean;
}

/** Draws the first frame of a page that has just been opened. How often the viewer looks at the clock tells what is going to move. */
export async function begin(page: Page): Promise<Moves> {
  const { reads } = await advance(page, 0);
  const moves = ({ 2: [false, false], 4: [false, true], 5: [true, false], 7: [true, true] } as Record<number, [boolean, boolean]>)[reads];
  if (!moves) throw new Error(`The viewer looked at the clock ${reads} times in the first frame of ${page.url()}. Has src/app/stage.ts changed? Then see how it does that now, and mend begin() in film/clock.ts`);
  return { camera: moves[0], pieces: moves[1] };
}
