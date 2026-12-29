import { describe, expect, it } from 'vitest';
import type { Color } from '../../src/ldraw/colors.ts';
import { letsThrough } from '../../src/render/materials.ts';

const color = (value: string): Color => ({ code: 1, name: 'x', value, edge: '#000000', opacity: 0.5, luminance: 0, finish: 'solid' });

describe('letsThrough', () => {
  it('lets most of all light through a clear part, but not all', () => {
    const [r, g, b] = letsThrough(color('#fcfcfc'));
    for (const v of [r, g, b]) {
      expect(v).toBeGreaterThan(0.8);
      expect(v).toBeLessThan(0.95);
    }
  });

  it('passes a dark part\'s own color and holds back the others', () => {
    const [r, g, b] = letsThrough(color('#0020a0'));
    expect(b).toBeGreaterThan(0.6);
    expect(r).toBeLessThan(0.15);
    expect(g).toBeLessThan(0.4);
  });

  it('stays between none and all, even for black', () => {
    for (const v of letsThrough(color('#000000'))) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
