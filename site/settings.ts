/** What has to be known about where the page will be. */

/** With "/" at its end. When it has a folder in it, the files go into that folder, and every link starts with it. The host is in wrangler.jsonc too. */
export const ADDRESS = 'https://lego.filippopa.com/';

/** The code. */
export { REPO } from '../src/home/shell.ts';

/** A page for each set with all of its pieces, and switches for the sets. Without, the page names the sets and shows what is in them, and publishes no list of pieces. Off until somebody has read the terms of the catalog: ATTRIBUTION.md. */
export const SET_PAGES: boolean = false;
