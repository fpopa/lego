/** Makes the forms of the home answer without loading the page anew. Everything works without this too. */

function settle(): void {
  for (const image of document.images) {
    if (image.complete) continue;
    image.classList.add('waiting');
    image.addEventListener('load', () => image.classList.remove('waiting'), { once: true });
    // The words that stand in for it.
    image.addEventListener('error', () => image.classList.remove('waiting'), { once: true });
  }
}

async function send(form: HTMLFormElement): Promise<void> {
  const fields = new URLSearchParams([...new FormData(form)].map(([name, value]) => [name, String(value)]));
  const response = form.method === 'get' ? await fetch(`${form.action}?${fields}`) : await fetch(form.action, { method: 'POST', body: fields });
  const next = new DOMParser().parseFromString(await response.text(), 'text/html');
  const focused = document.activeElement?.id;
  const open = [...document.querySelectorAll('li:has(details[open])')].map((li) => li.id);
  // Pictures that are there stay, so that nothing flickers.
  const pictures = new Map([...document.images].map((image) => [image.getAttribute('src'), image]));
  for (const image of next.images) {
    const there = pictures.get(image.getAttribute('src'));
    if (there) image.replaceWith(there);
    pictures.delete(image.getAttribute('src'));
  }
  document.querySelector('main')!.replaceWith(next.querySelector('main')!);
  document.title = next.title;
  for (const id of open) document.getElementById(id)?.querySelector('details')?.setAttribute('open', '');
  settle();
  if (form.method === 'get') history.replaceState(null, '', response.url);
  else history.replaceState(null, '', '/sets');
  const target = document.getElementById(focused ?? '') ?? document.getElementById('undo') ?? document.getElementById('find');
  (target instanceof HTMLButtonElement && target.disabled ? target.closest('li')?.querySelector('summary') : target)?.focus({ preventScroll: true });
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.select();
}

document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement;
  // From another page the browser goes there.
  if (new URL(form.action).pathname !== location.pathname) return;
  event.preventDefault();
  // When the server is gone, the browser says so better than we could.
  send(form).catch(() => form.submit());
});
settle();

export {};
