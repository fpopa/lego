import { describe, expect, it } from 'vitest';
import { counted, html } from '../../src/home/html.ts';
import { setsPage, type Changed, type Removed, type ShownSet } from '../../src/home/sets-page.ts';

describe('html', () => {
  it('escapes what is put in, also in lists, but not what html made', () => {
    expect(html`<p title="${'"><script>'}">${['a & b', html`<b>${"it's"}</b>`]}${undefined}${false}${0}</p>`.text).toBe('<p title="&quot;&gt;&lt;script&gt;">a &amp; b<b>it&#39;s</b>0</p>');
  });

  it('counts in words up to twenty', () => {
    expect([counted(1, 'box', 'boxes'), counted(14, 'set'), counted(20, 'set'), counted(1021, 'set')]).toEqual(['one box', 'fourteen sets', 'twenty sets', '1,021 sets']);
  });
});

describe('setsPage', () => {
  const lantern: ShownSet = { set: '100-1', name: 'Lantern & <Tree>', year: 2025, listed: 5, boxes: 2, pieces: 5, undrawn: 1 };
  const text = (page: { text: string }): string => page.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('counts all boxes, and says what a picture lacks', () => {
    const page = setsPage({ sets: [lantern], unknown: [] });
    expect(text(page)).toMatch(/One set, out of their boxes 10 pieces in all/);
    expect(text(page)).toMatch(/Lantern &amp; &lt;Tree&gt; 100 · 2025 · 10 pieces 1 piece not in the picture Use its pieces 2 boxes/);
    expect(page.text).not.toContain('<Tree>');
  });

  it('has words in place of a picture without pieces', () => {
    const page = setsPage({ sets: [{ ...lantern, undrawn: 5 }], unknown: [] });
    expect(page.text).not.toContain('<img');
    expect(text(page)).toContain('No picture: we have no shapes for these pieces.');
  });

  it('asks for sets when there are none', () => {
    expect(text(setsPage({ sets: [], unknown: [] }))).toMatch(/Which sets do you have\?/);
  });

  it('shows what was found before it is added, and says when it is there already', () => {
    const answer = { found: true as const, set: lantern, others: [], shown: { ...lantern, boxes: 0 } };
    expect(text(setsPage({ sets: [], unknown: [], search: { typed: '100', answer } }))).toMatch(/Lantern .* 100 · 2025 · 5 pieces Add to my sets/);
    const again = setsPage({ sets: [lantern], unknown: [], search: { typed: '100', answer } });
    expect(text(again)).toMatch(/You already have two boxes of it\. Add another box/);
    expect(again.text).toContain('name="boxes" value="3"');
  });

  it('has a switch on each set, and counts what is off apart', () => {
    const page = setsPage({ sets: [lantern, { ...lantern, set: '200-1', name: 'Bridge', use: false }], unknown: [] });
    expect(text(page)).toContain('10 pieces in use, and 10 in one set switched off.');
    expect(page.text).toMatch(/name="set" value="100-1"><input type="hidden" name="use" value="no"><button class="switch" id="use-100-1" role="switch" aria-checked="true"/);
    expect(page.text).toMatch(/<li id="set-200-1" class="off">.*name="use" value="yes"><button class="switch" id="use-200-1" role="switch" aria-checked="false"/s);
  });

  it('says what a change did, and is honest when it did nothing', () => {
    const says = (changed: Partial<Changed>, removed?: Removed): string =>
      text(setsPage({ sets: [lantern], unknown: [], changed: { name: 'Lantern', pieces: 0, can: [], cannot: [], ...changed }, ...(removed && { removed }) }));
    const [seam, tug] = [{ name: 'the-seam', title: 'The Seam' }, { name: 'tug', title: 'The Tug' }];
    expect(says({ pieces: 5, can: [seam, tug] })).toMatch(/You can now build The Seam and The Tug ?\./);
    expect(says({ pieces: -5, cannot: [seam] })).toMatch(/You can no longer build The Seam ?\./);
    expect(says({ pieces: 5 })).toMatch(/No new builds yet\. You have 5 more pieces to use, and an AI agent can design a build from them: docs\/make-your-own\.md says how\./);
    expect(says({ pieces: -1 })).toContain('1 piece fewer to use. What you can build stays the same.');
    expect(says({})).toContain('Lantern is switched off, so its pieces do not count.');
    const page = setsPage({ sets: [], unknown: [], removed: { set: '100-1', name: 'Lantern', boxes: 2, use: false }, changed: { name: 'Lantern', pieces: 0, can: [], cannot: [] } });
    expect(text(page)).toMatch(/Lantern is off your list\. Put it back/);
    expect(page.text).toMatch(/name="boxes" value="2"><input type="hidden" name="use" value="no"><button class="plain" id="undo"/);
  });

  it('keeps sets the catalog lost in sight, and lets a removal be undone', () => {
    const page = setsPage({ sets: [], unknown: [{ set: '7-1', boxes: 1 }], removed: { set: '100-1', name: 'Lantern', boxes: 2 } });
    expect(text(page)).toMatch(/7-1 is on your list, but the catalog no longer has it.* Lantern is off your list\. Put it back/);
    // A form ends a <p>, which would lose the button.
    expect(page.text).not.toMatch(/<p[^>]*>(?:(?!<\/p>).)*<form/s);
  });
});
