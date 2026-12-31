/**
 * Less drawing where Chrome does it in software, as on GitHub: a finished picture there takes minutes. The size, the light
 * and the shaders are the same, only fewer quick pictures are averaged. A Mac draws them all.
 */
import type { takePictures } from '../../src/headless/chrome.ts';

export const MOST = process.platform === 'darwin' ? Infinity : 8;

type Chrome = { readonly takePictures: typeof takePictures };

/** For `vi.mock`, before anything else has loaded it. */
export const drawsLess = <C extends Chrome>(chrome: C): C => ({
  ...chrome,
  takePictures: (model, request) => chrome.takePictures(model, { ...request, samples: Math.min(request.samples, MOST) }),
});
