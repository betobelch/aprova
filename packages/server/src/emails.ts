import { escapeHtml } from '@aprova/core';
import { env } from './env';
import { enqueue } from './queue';

export type Mail = { subject: string; title: string; lines: string[]; quote?: Array<{ who: string; text: string }>; action?: { label: string; url: string }; foot?: string };

/** E-mail em texto e HTML a partir da mesma estrutura. Todo valor passa por escapeHtml. */
export function compose(m: Mail): { subject: string; text: string; html: string } {
  const e = escapeHtml;
  const text = [m.title, '', ...m.lines, ...(m.quote ?? []).map((q) => `- ${q.who}: ${q.text}`), ...(m.action ? ['', `${m.action.label}: ${m.action.url}`] : []), ...(m.foot ? ['', m.foot] : [])].join('\n');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#FAFAF8;color:#1C1C1A;font-family:'Instrument Sans',Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #D6D5CF"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font:12px 'Courier New',monospace;color:#5F5E58">APROVA</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600">${e(m.title)}</h1>
${m.lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.55">${e(l)}</p>`).join('')}
${(m.quote ?? []).map((q) => `<p style="margin:0 0 12px;padding:0 0 0 12px;border-left:2px solid #C23117;font-size:14px;line-height:1.5"><strong>${e(q.who)}</strong><br>${e(q.text).replace(/\n/g, '<br>')}</p>`).join('')}
${m.action ? `<p style="margin:24px 0"><a href="${e(m.action.url)}" style="display:inline-block;background:#1C1C1A;color:#ffffff;text-decoration:none;padding:12px 20px;font-size:15px;font-weight:600">${e(m.action.label)}</a></p><p style="margin:0;font-size:12px;color:#5F5E58;word-break:break-all">${e(m.action.url)}</p>` : ''}
${m.foot ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #D6D5CF;font-size:12px;line-height:1.5;color:#5F5E58">${e(m.foot)}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  return { subject: m.subject.replace(/[\r\n]+/g, ' '), text, html };
}

export async function sendMail(to: string, mail: Mail, options: { id?: string; attachment?: { key: string; fileName: string } } = {}) {
  // Domínio reservado das contas de demonstração: não existe caixa de entrada.
  if (to.endsWith('.invalid')) return;
  await enqueue('email', { to, ...compose(mail), ...(options.attachment ? { attachment: options.attachment } : {}) }, options.id ? { id: options.id } : {});
}

export const link = (path: string) => `${env.appUrl}${path}`;
