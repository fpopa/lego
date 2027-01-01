/**
 * Counts the visits with PostHog, and the links to the code that are opened. docs/site.md has the table of what is sent.
 * Nothing is kept in the browser, and nothing is loaded or sent from any other address than the site's own.
 * PostHog is fetched after the page is shown. What is opened before that waits here; if it never comes, nothing else changes.
 */
import type { CaptureResult } from 'posthog-js/dist/module.slim.no-external.js';
import { findCountry, type Country } from './country.ts';
import { HOST, KEY } from './posthog.ts';

/** Put in by export.ts: the host of the site, and where the code is. */
declare const SITE_HOST: string;
declare const SITE_CODE: string;

type Send = (link: string, at: Date) => void;

const waiting: Parameters<Send>[] = [];
let send: Send = (...opened) => void waiting.push(opened);

/**
 * A link leaves the page, so its event is sent here and not by PostHog's library. The library sends an event again when the
 * page is gone before the answer is there, and it would count twice; its other way, sendBeacon, is stopped by some blockers.
 * The event is the library's own, finished, and goes the way the library sends one that is not zipped: as base64, which needs
 * no question to the server first.
 */
function sendNow(event: CaptureResult): null {
  const body = new TextEncoder().encode(JSON.stringify({ api_key: KEY, batch: [event], sent_at: new Date() }));
  // keepalive: the request outlives the page.
  fetch(`${HOST}/e/?compression=base64`, { method: 'POST', body: btoa(String.fromCharCode(...body)), keepalive: true }).catch(() => {});
  // The library is done with it.
  return null;
}

async function start(asked: Promise<Country>): Promise<void> {
  try {
    // A slow answer holds the count up for a second at most. The events after it still get the country.
    let country: Country = {};
    const found = asked.then((properties) => void (country = properties));
    const [{ posthog }] = await Promise.all([
      import('posthog-js/dist/module.slim.no-external.js'),
      Promise.race([found, new Promise((done) => setTimeout(done, 1000))]),
    ]);
    posthog.init(KEY, {
      api_host: HOST,
      defaults: '2026-08-30',
      cookieless_mode: 'always',
      persistence: 'memory',
      person_profiles: 'never',
      // Once for each page that is loaded: the steps of a build change the address, and are not pages.
      capture_pageview: true,
      // The rest of what PostHog can do stays off, whatever its project settings say.
      capture_pageleave: false,
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      disable_external_dependency_loading: true,
      // No click numbers of advertisers in the addresses.
      mask_personal_data_properties: true,
      before_send: (event) => {
        if (event) Object.assign(event.properties, country);
        return event?.event === 'link opened' ? sendNow(event) : event;
      },
    });
    send = (link, timestamp) => void posthog.capture('link opened', { link }, { timestamp });
    for (const opened of waiting) send(...opened);
  } catch {
    // Blocked.
    send = () => {};
  }
  waiting.length = 0;
}

function opened({ target, type, button }: MouseEvent): void {
  // The middle button opens a link too, the right one does not.
  if (type === 'auxclick' && button !== 1) return;
  const link = target instanceof Element && target.closest<HTMLAnchorElement>('a[href]');
  if (link && (link.href === SITE_CODE || link.href.startsWith(`${SITE_CODE}/`))) send(link.host + link.pathname, new Date());
}

if (location.hostname === SITE_HOST) {
  const asked = findCountry();
  addEventListener('click', opened, true);
  addEventListener('auxclick', opened, true);
  // Once everything is on the page and painted; not later than three seconds, if something on it is slow.
  const loaded = new Promise<unknown>((done) => (document.readyState === 'complete' ? done(0) : addEventListener('load', done)));
  const painted = new Promise<unknown>((done) => new PerformanceObserver(done).observe({ type: 'paint', buffered: true }));
  void Promise.race([Promise.all([loaded, painted]), new Promise((done) => setTimeout(done, 3000))]).then(() => start(asked));
}
