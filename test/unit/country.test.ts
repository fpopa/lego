import { afterEach, expect, it, vi } from 'vitest';
import { findCountry } from '../../site/country.ts';
import worker from '../../site/worker.ts';

/** What the Worker answers somebody from there. Cloudflare knows more, which must not get out. */
async function ask(country: string | undefined, path = '/country'): Promise<Response> {
  const request = Object.assign(new Request(`https://example.com${path}`), { cf: { ...(country !== undefined && { country }), city: 'Cluj-Napoca', latitude: '46.7' } });
  return worker.fetch(request, { ASSETS: { fetch: async () => new Response('a file') } });
}

afterEach(() => vi.unstubAllGlobals());

it('answers with the two letters of the country only, and lets nobody keep them', async () => {
  const answer = await ask('RO');
  expect(await answer.text()).toBe('RO');
  expect(answer.headers.get('cache-control')).toBe('no-store');
});

it.each(['XX', 'T1', undefined])('answers with nothing when the country is not known: %s', async (country) => {
  const answer = await ask(country);
  expect([answer.status, await answer.text()]).toEqual([204, '']);
});

it('leaves every other address to the files', async () => {
  expect(await (await ask('RO', '/')).text()).toBe('a file');
});

it('gives the country the names that PostHog has for it', async () => {
  vi.stubGlobal('fetch', () => ask('RO'));
  expect(await findCountry()).toEqual({ $geoip_country_code: 'RO', $geoip_country_name: 'Romania' });
});

it.each<[string, () => Promise<Response>]>([
  ['is not known', () => ask('XX')],
  ['cannot be asked for', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['comes with an error', async () => new Response('RO', { status: 500 })],
  ['is a page', async () => new Response('<!doctype html>')],
])('gives nothing when the country %s', async (_, answer) => {
  vi.stubGlobal('fetch', answer);
  expect(await findCountry()).toEqual({});
});
