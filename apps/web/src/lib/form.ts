import { ForbiddenError } from '@aprova/core';
import { UserError } from '@aprova/server';

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string> };

/** Executa uma ação de formulário e devolve erros por campo com o que a pessoa digitou (menos senhas). */
export async function attempt(form: FormData, fn: () => Promise<string | void>): Promise<FormState> {
  try {
    return { ok: true, message: (await fn()) || undefined };
  } catch (e) {
    if (!(e instanceof UserError || e instanceof ForbiddenError)) throw e;
    const values = Object.fromEntries([...form.entries()].filter(([k, v]) => typeof v === 'string' && !/password|token/i.test(k))) as Record<string, string>;
    return { message: e.message, errors: e instanceof UserError ? e.fieldErrors : {}, values };
  }
}
