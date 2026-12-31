/**
 * How many quick pictures are averaged into one. Without a graphics chip each takes a good part of a second, so the tests
 * set `mostQuickPictures` before the page loads: what they look at is there with a few, only not as smooth.
 */
declare global {
  var mostQuickPictures: number | undefined;
}

export const quickPictures = (good: number): number => Math.min(good, globalThis.mostQuickPictures ?? good);
