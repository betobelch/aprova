export function slugify(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'item'
  );
}

/**
 * Comentários são sempre texto puro: guardamos o que a pessoa digitou, sem interpretar HTML,
 * e tiramos só caracteres de controle e de inversão de direção (usados para disfarçar links).
 * O escape acontece na saída: React na tela, escapeHtml nos e-mails.
 */
export function cleanText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
     
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export type Mentionable = { id: string; name: string };
export type Segment = { text: string; mention?: string };

/** Quebra o texto em trechos, separando "@Nome da Pessoa" de quem é da equipe. Nomes maiores têm prioridade. */
export function splitMentions(body: string, people: readonly Mentionable[]): Segment[] {
  const sorted = [...people].sort((a, b) => b.name.length - a.name.length);
  const out: Segment[] = [];
  let plain = '';
  for (let i = 0; i < body.length; ) {
    const before = i === 0 ? '' : body[i - 1]!;
    if (body[i] === '@' && !/[\p{L}\p{N}]/u.test(before)) {
      const hit = sorted.find((p) => {
        const end = i + 1 + p.name.length;
        return body.slice(i + 1, end).toLowerCase() === p.name.toLowerCase() && !/[\p{L}\p{N}]/u.test(body[end] ?? '');
      });
      if (hit) {
        if (plain) out.push({ text: plain });
        plain = '';
        out.push({ text: body.slice(i, i + 1 + hit.name.length), mention: hit.id });
        i += 1 + hit.name.length;
        continue;
      }
    }
    plain += body[i++];
  }
  if (plain) out.push({ text: plain });
  return out;
}

export const mentionedIds = (body: string, people: readonly Mentionable[]): string[] => [
  ...new Set(splitMentions(body, people).flatMap((s) => (s.mention ? [s.mention] : []))),
];

const TZ = 'America/Sao_Paulo';
const parts = (d: Date | string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...o }).format(new Date(d));

/** "18 dez" */
export const shortDate = (d: Date | string) =>
  parts(d, { day: 'numeric', month: 'short' }).replace(' de ', ' ').replace('.', '');
/** "18/12 às 14h32" */
export const dateTime = (d: Date | string) =>
  `${parts(d, { day: '2-digit', month: '2-digit' })} às ${parts(d, { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', 'h')}`;
/** "18/12/2026 às 14h32min05s (horário de Brasília)" */
export const fullDateTime = (d: Date | string) =>
  `${parts(d, { day: '2-digit', month: '2-digit', year: 'numeric' })} às ${parts(d, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(':', 'h').replace(':', 'min')}s (horário de Brasília)`;
export const longDate = (d: Date | string) => parts(d, { day: '2-digit', month: '2-digit', year: 'numeric' });

export const money = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export function bytes(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: n < 10 && i > 1 ? 1 : 0 }).format(n)} ${units[i]}`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
