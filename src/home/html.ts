/** Pages as text. What is put into html`...` is escaped, unless it was made by html`...` itself. */

export class Html {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

export type Content = Html | string | number | false | undefined | readonly Content[];

const ESCAPED: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function html(parts: TemplateStringsArray, ...values: readonly Content[]): Html {
  return new Html(parts.reduce((all, part, i) => all + show(values[i - 1]) + part));
}

function show(value: Content): string {
  if (value === undefined || value === false) return '';
  if (value instanceof Html) return value.text;
  if (typeof value === 'object') return value.map(show).join('');
  return String(value).replace(/[&<>"']/g, (c) => ESCAPED[c]!);
}

const NUMBERS = 'no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');

/** "fourteen sets", "one set", "21 sets": as a book writes it. */
export function counted(n: number, one: string, many = `${one}s`): string {
  return `${NUMBERS[n] ?? figures(n)} ${n === 1 ? one : many}`;
}

/** "3,727" */
export function figures(n: number): string {
  return n.toLocaleString('en-US');
}

/** "3,727 pieces" */
export function amount(n: number, one: string, many = `${one}s`): string {
  return `${figures(n)} ${n === 1 ? one : many}`;
}

/** "a", "a and b", "a, b and c" */
export function listed(items: readonly Content[]): Html {
  return html`${items.map((item, i) => [i > 0 && (i === items.length - 1 ? ' and ' : ', '), item])}`;
}

export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
