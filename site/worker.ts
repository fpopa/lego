/**
 * Runs at Cloudflare, and only for `/country`: it answers with the two letters of the country a request comes from, which
 * Cloudflare knows, and with nothing else. country.ts asks for them. `wrangler.jsonc` sends everything else to the files.
 */
export interface FromCloudflare extends Request {
  readonly cf?: { readonly country?: string };
}

export default {
  fetch(request: FromCloudflare, env: { readonly ASSETS: { fetch(request: Request): Promise<Response> } }): Response | Promise<Response> {
    if (new URL(request.url).pathname !== '/country') return env.ASSETS.fetch(request);
    const country = request.cf?.country ?? '';
    // XX is Cloudflare's word for unknown, and T1 for Tor.
    const known = /^[A-Z]{2}$/.test(country) && country !== 'XX';
    return new Response(known ? country : null, { status: known ? 200 : 204, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' } });
  },
};
