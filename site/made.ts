/** The page that tells how all of this was made. Its words, times and numbers were settled by the owner, and nothing here counts them again: they end when the site was ready. */
import { amount, html, type Html } from '../src/home/html.ts';
import { NAME } from '../src/home/shell.ts';
import { openingPicture, openingTag, page, PHONE, photo, type Site } from './pages.ts';

type Span = readonly [from: number, to: number];

/** In minutes since midnight of the first day: from the go until the website was ready. */
const DAY: Span = [18, 1489];
const AT_WORK: readonly Span[] = [[18, 502], [919, 1143], [1201, 1226], [1376, 1398], [1431, 1489]];
const I_WROTE: readonly Span[] = [[18, 22], [71, 72], [919, 927], [943, 944], [954, 983], [994, 995], [1034, 1035], [1201, 1202], [1376, 1377], [1389, 1390], [1431, 1432], [1465, 1472]];
const HOURS = [60, 420, 780, 1140];

const FACTS = [
  ['2 h 34 min', 'from my go to a first version I could use'],
  ['24.5 hours', 'from my go to a finished website, on the clock'],
  ['33', 'messages from me, 8 of them before it was usable'],
  ['1 to 2.5 h', 'of my own time, an estimate from about a dozen short sittings'],
] as const;

const MOMENTS: readonly { readonly at: string; readonly key?: string; readonly says: string }[] = [
  { at: '00:18', says: 'I say go.' },
  { at: '02:13', says: 'The first full build passes every check: a whale with a lighthouse, 571 pieces in 110 steps.' },
  { at: '02:52', key: 'Usable.', says: 'The app has my sets and their pieces, and the whale opens with its instructions.' },
  { at: '08:22', says: 'Three more large builds are done and wait for me.' },
  { at: '15:22', says: 'I look at the builds on my phone, minutes after asking for that.' },
  { at: '16:31', says: 'The website is complete as a preview, 64 minutes after I asked for one.' },
  { at: '00:49', says: 'Everything is ready. After my last yes, the website and the code are public at 01:14.' },
];

/** The large builds of that first night. */
const OF_THE_NIGHT = ['whale', 'five-and-a-half', 'island-tug', 'the-seam'];

export function madePage(site: Site): Html {
  const { repo, address, root, builds } = site;
  const [first] = builds;
  const shown = OF_THE_NIGHT.flatMap((name) => builds.find((b) => b.name === name) ?? []);
  return page(
    site,
    { title: `How I built ${NAME}`, description: 'An app that designs new builds from the LEGO sets I own, made by a team of AI agents, run by Shotcaller.', path: 'made/', color: first!.about.page },
    html`<section class="opening-scene">
  ${openingPicture(site)}
  <div class="words">
    <h1>How I built ${NAME}</h1>
    <p class="lead">I asked for an app that looks at the LEGO sets I own and designs new builds from exactly those pieces. A team of AI agents, run by Shotcaller, had a first version I could use after two and a half hours.</p>
  </div>
  ${openingTag(site)}
</section>

<section class="day">
  <h2>One day, mostly without me</h2>
  <ul class="numbers">${FACTS.map(([number, what]) => html`<li><strong>${number}</strong> ${what}</li>`)}</ul>
  <div class="bars">
    <h3>Agents at work: 13.5 hours. In the gaps they waited for me.</h3>
    ${bar('at-work', 'Agents at work', AT_WORK)}
    <h3>When I wrote</h3>
    ${bar('i-wrote', 'When I wrote', I_WROTE)}
    <div class="hours" aria-hidden="true">${HOURS.map((at) => html`<span style="left: ${along(at - DAY[0])}">${clock(at)}</span>`)}</div>
  </div>
  <ol class="moments">${MOMENTS.map(({ at, key, says }) => html`<li ${key !== undefined && html`class="key"`}><time>${at}</time><p>${key !== undefined && html`<strong>${key}</strong> `}${says}</p></li>`)}</ol>
</section>

<section class="night">
  <div class="halves">
    <div><h2>While I wrote nothing</h2>
    <p>In the first minutes I said which sets are mine and that the lead agent may add changes that pass their tests. Then I was silent for 14 hours. The agents worked through the first seven.</p></div>
    <div><p>Builders worked side by side on the parts catalog, the app, the instructions and a checker with five rules: the pieces are mine, they don't collide, they connect, the build stands, and every step can really be done.</p>
    <p>The whale passed all five. Then an agent that had not designed it found it too rough, so the lead put it aside and started again.</p></div>
  </div>
</section>
<ul class="of-the-night">${shown.map((b) => html`<li style="--page: ${b.about.page}"><a href="${root}builds/${b.name}/">${photo(site, b, 'cover', '', `${PHONE} 50vw, 25vw`)}<h3>${b.title}</h3></a><p>${amount(b.pieces, 'piece')}</p></li>`)}</ul>

<section class="halves steered">
  <div><h2>Where I steered</h2>
  <ul>
    <li>I wanted to see builds. The app was on my phone minutes later.</li>
    <li>I asked for a public page, and for a way to add sets or leave some out.</li>
    <li>I asked for three more big builds that leave my train alone.</li>
    <li>At the end I cut: a shorter first page, no pictures of single sets.</li>
  </ul></div>
  <div><h2>What Shotcaller took care of</h2>
  <ul>
    <li>It split the work among 13 builders, at most three at a time.</li>
    <li>The lead tested each of 42 changes before it went in.</li>
    <li>Agents that had not designed a build judged it, and weak ones went back.</li>
    <li>It asked me only 13 questions in all.</li>
  </ul>
  <p>What fell short: none of the large builds reached the aim the lead had set for them beside official sets.</p></div>
</section>

<section class="with">
  <h2>Made with Shotcaller</h2>
  <p class="lead">Shotcaller runs a team of AI agents for you: a lead that plans, checks and asks, and builders that each do one piece of work. By the time the website was ready, this team had made 10 builds that passed every check, the app, the instructions and the website.</p>
  <p class="acts"><a class="go" href="https://shotcaller.dev">shotcaller.dev</a><a class="outline" href="${root}">${new URL(address).host}</a><a class="outline" href="${repo}">The code on GitHub</a></p>
  <p class="small-print">All times are local, 30 to 31 December 2026. The counts end at 00:49, when the website was ready. A personal project, not affiliated with the LEGO Group. Part shapes: LDraw Parts Library, CC BY 4.0.</p>
</section>`,
  );
}

/** Drawn by the style alone. Who does not see it gets the times. */
function bar(kind: string, name: string, spans: readonly Span[]): Html {
  const times = spans.map(([from, to]) => `${clock(from)} to ${clock(to)}`).join(', ');
  return html`<div class="bar ${kind}" role="img" aria-label="${name}: ${times}">${spans.map(([from, to]) => html`<i style="left: ${along(from - DAY[0])}; width: ${along(to - from)}"></i>`)}</div>`;
}

function along(minutes: number): string {
  return `${((minutes / (DAY[1] - DAY[0])) * 100).toFixed(2)}%`;
}

function clock(minutes: number): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}
