'use client';
import { createContext, useActionState, useContext, useEffect, useId, useRef } from 'react';
import type { FormState } from '@/lib/form';

const Ctx = createContext<FormState>({});
export type Action = (state: FormState, form: FormData) => Promise<FormState>;

export function Formulario({ action, enviar, children, className = 'formulario', variante = 'cheio', aoConcluir }: {
  action: Action; enviar: string; children?: React.ReactNode; className?: string; variante?: string; aoConcluir?: () => void;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const done = useRef(aoConcluir);
  useEffect(() => { done.current = aoConcluir; });
  useEffect(() => { if (state.ok) done.current?.(); }, [state]);
  return (
    <form action={dispatch} className={className} noValidate>
      <Ctx value={state}>{children}</Ctx>
      {state.message && <p className={`aviso ${state.ok ? 'bom' : 'ruim'}`} role={state.ok ? 'status' : 'alert'}>{state.message}</p>}
      <button className={`botao ${variante}`} disabled={pending} aria-busy={pending}>{pending ? 'Aguarde…' : enviar}</button>
    </form>
  );
}

type CampoProps = { nome: string; rotulo: string; dica?: string; padrao?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'name'>;
export function Campo({ nome, rotulo, dica, padrao, ...input }: CampoProps) {
  const id = useId();
  const { errors, values } = useContext(Ctx);
  const erro = errors?.[nome];
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} name={nome} className="entrada" key={values?.[nome]} defaultValue={input.type === 'file' ? undefined : (values?.[nome] ?? padrao)} aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-e` : dica ? `${id}-d` : undefined} {...input} />
      {erro ? <span className="erro" id={`${id}-e`}>{erro}</span> : dica ? <span className="dica" id={`${id}-d`}>{dica}</span> : null}
    </div>
  );
}

export function Escolha({ nome, rotulo, opcoes, padrao }: { nome: string; rotulo: string; opcoes: Array<[string, string]>; padrao?: string }) {
  const id = useId();
  const { errors, values } = useContext(Ctx);
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} name={nome} className="entrada" key={values?.[nome]} defaultValue={values?.[nome] ?? padrao}>
        {opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {errors?.[nome] && <span className="erro">{errors[nome]}</span>}
    </div>
  );
}

export function Aceite() {
  const { errors } = useContext(Ctx);
  return (
    <div className="campo">
      <label className="marcar"><input type="checkbox" name="aceite" /> <span>Li e aceito os <a href="/termos" target="_blank">termos de uso</a> e a <a href="/privacidade" target="_blank">política de privacidade</a>.</span></label>
      {errors?.acceptTerms && <span className="erro">{errors.acceptTerms}</span>}
    </div>
  );
}
