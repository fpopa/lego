/**
 * The country of a visit, under the names PostHog has for it. PostHog cannot find it itself: it removes the address of the
 * visitor first. `worker.ts` answers with two letters, or with nothing when the country is not known. Whatever goes wrong, this
 * gives no properties and no error.
 */
export type Country = { readonly $geoip_country_code?: string; readonly $geoip_country_name?: string };

export async function findCountry(): Promise<Country> {
  try {
    const answer = await fetch('/country');
    const code = answer.ok ? await answer.text() : '';
    if (!/^[A-Z]{2}$/.test(code)) return {};
    return { $geoip_country_code: code, $geoip_country_name: new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code };
  } catch {
    return {};
  }
}
