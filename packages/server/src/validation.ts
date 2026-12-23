import { z } from 'zod';
import { cleanText, isValidAnchor } from '@aprova/core';
import { UserError } from './errors';

export const text = (max: number, empty: string) =>
  z.string({ error: empty }).transform(cleanText).pipe(z.string().min(1, empty).max(max, `Use no máximo ${max} caracteres.`));
export const optionalText = (max: number) =>
  z.string().optional().transform((v) => cleanText(v ?? '') || null).pipe(z.string().max(max, `Use no máximo ${max} caracteres.`).nullable());
/** Nomes: uma linha só. */
export const nameField = (empty: string, max = 80) =>
  text(max, empty).transform((v) => v.replace(/\s+/g, ' ')).pipe(z.string().min(2, 'Use pelo menos 2 caracteres.'));

export const emailSchema = z
  .string({ error: 'Informe o e-mail.' }).trim().toLowerCase()
  .min(1, 'Informe o e-mail.').max(254, 'E-mail longo demais.').pipe(z.email('Informe um e-mail válido.'));
export const passwordSchema = z
  .string({ error: 'Informe a senha.' })
  .min(10, 'A senha precisa ter pelo menos 10 caracteres.').max(128, 'A senha pode ter no máximo 128 caracteres.');
const terms = z.literal(true, { error: 'Aceite os termos de uso e a política de privacidade.' });

export const signupSchema = z.object({
  studioName: nameField('Informe o nome do estúdio.'), name: nameField('Informe seu nome.'),
  email: emailSchema, password: passwordSchema, acceptTerms: terms,
});
export const newMemberSchema = z.object({ name: nameField('Informe seu nome.'), password: passwordSchema, acceptTerms: terms });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Informe a senha.').max(128) });
export const inviteSchema = z.object({ email: emailSchema, role: z.enum(['DESIGNER', 'VIEWER'], { error: 'Escolha um perfil.' }) });

export const anchorSchema = z
  .object({ x: z.number(), y: z.number(), w: z.number().nullish(), h: z.number().nullish() })
  .refine(isValidAnchor, 'Posição inválida.');

/** Valida e transforma erros do zod em mensagens por campo. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) fieldErrors[issue.path.join('.') || 'form'] ??= issue.message;
  throw new UserError(fieldErrors.form ?? 'Confira os campos destacados.', fieldErrors);
}
