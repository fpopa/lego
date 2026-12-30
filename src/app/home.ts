/** Makes the pages of the home answer without loading them anew. Everything works without this too. */

function settle(): void {
  for (const image of document.images) {
    if (image.complete) continue;
    image.classList.add('waiting');
    image.addEventListener('load', () => image.classList.remove('waiting'), { once: true });
    // The words that stand in for it.
    image.addEventListener('error', () => image.classList.remove('waiting'), { once: true });
  }
}

/** Counts what was asked for, so that a late answer does not replace a newer one. */
let asked = 0;

/** Shows the answer in place of what is there. What stays the same is kept: pictures, the keyboard's place, an open list. */
async function show(answer: Promise<Response>): Promise<Response | undefined> {
  const mine = ++asked;
  const response = await answer;
  const text = await response.text();
  if (mine !== asked) return undefined;
  const next = new DOMParser().parseFromString(text, 'text/html');
  const focused = document.activeElement?.id;
  const open = [...document.querySelectorAll('li:has(details[open])')].map((li) => li.id);
  // Pictures that are there stay, so that nothing flickers.
  const pictures = new Map([...document.images].map((image) => [image.getAttribute('src'), image]));
  for (const image of next.images) {
    const there = pictures.get(image.getAttribute('src'));
    if (there) image.replaceWith(there);
    pictures.delete(image.getAttribute('src'));
  }
  // What is being typed goes on.
  const words = document.querySelector<HTMLInputElement>('#words');
  const caret = words?.selectionStart ?? null;
  if (words && focused === 'words') next.querySelector('#words')?.replaceWith(words);
  document.querySelector('main')!.replaceWith(next.querySelector('main')!);
  document.title = next.title;
  // The color at the top is that of the first build.
  document.body.style.cssText = next.body.style.cssText;
  for (const id of open) document.getElementById(id)?.querySelector('details')?.setAttribute('open', '');
  settle();
  const target = document.getElementById(focused ?? '') ?? ['undo', 'find', 'about'].map((id) => document.getElementById(id)).find((e) => e !== null);
  (target instanceof HTMLButtonElement && target.disabled ? target.closest('li')?.querySelector('summary') : target)?.focus({ preventScroll: true });
  if (document.activeElement === words) words?.setSelectionRange(caret, caret);
  else if (document.activeElement instanceof HTMLInputElement) document.activeElement.select();
  return response;
}

function addressOf(form: HTMLFormElement): string {
  return `${form.action}?${fieldsOf(form)}`;
}

function fieldsOf(form: HTMLFormElement): URLSearchParams {
  return new URLSearchParams([...new FormData(form)].map(([name, value]) => [name, String(value)]));
}

async function send(form: HTMLFormElement): Promise<void> {
  const get = form.method === 'get';
  const response = await show(get ? fetch(addressOf(form)) : fetch(form.action, { method: 'POST', body: fieldsOf(form) }));
  if (response) history.replaceState(null, '', get ? response.url : location.pathname);
  // What an undo brought back.
  if (response) document.getElementById(`dismiss-${fieldsOf(form).get('build')}`)?.focus({ preventScroll: true });
}

document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement;
  const { pathname } = new URL(form.action);
  // From another page the browser goes there. The home stays: only one build leaves it, or comes back.
  if (pathname !== location.pathname && !(pathname === '/dismissed' && location.pathname === '/')) return;
  event.preventDefault();
  // Safari does not focus a button that is clicked, and the keyboard's place would be lost.
  event.submitter?.focus({ preventScroll: true });
  // When the server is gone, the browser says so better than we could.
  send(form).catch(() => form.submit());
});

// The note at the bottom about the last change.
document.addEventListener('click', (event) => {
  const close = (event.target as Element).closest('[data-close]');
  if (!close) return;
  event.preventDefault();
  close.closest('.undo')!.remove();
});

// --- the pieces: from one selection to the next, under the same picture ---

document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest('a');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  // In the picture they are links of SVG, whose `href` is not a text.
  const to = new URL(link.getAttribute('href')!, location.href);
  if (location.pathname !== '/pieces' || to.origin !== location.origin || to.pathname !== '/pieces') return;
  event.preventDefault();
  show(fetch(to)).then(
    (response) => {
      if (!response) return;
      history.pushState(null, '', to);
      scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    },
    () => location.assign(to),
  );
});

addEventListener('popstate', () => {
  if (location.pathname === '/pieces') show(fetch(location.href)).catch(() => location.reload());
});

let typing: ReturnType<typeof setTimeout> | undefined;
document.addEventListener('input', (event) => {
  const words = event.target as HTMLInputElement;
  if (words.id !== 'words') return;
  clearTimeout(typing);
  typing = setTimeout(() => void send(words.form!).catch((error: unknown) => console.warn(error)), 250);
});

settle();

export {};
