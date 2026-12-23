import Link from 'next/link';
import { Logo } from './marca';
import css from './marketing.module.css';

export const Topo = () => (
  <header className={`topo ${css.topo}`}><Logo /><nav aria-label="Site"><Link className="so-largo" href="/#precos">Preços</Link><Link className="so-largo" href="/#duvidas">Dúvidas</Link></nav><Link href="/entrar">Entrar</Link><Link className="botao cheio" href="/cadastro">Criar conta</Link></header>
);
export const Rodape = () => (
  <footer className={css.fim}><div><Logo /><Link href="/termos">Termos de uso</Link><Link href="/privacidade">Privacidade</Link></div></footer>
);
export const PaginaTexto = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <><Topo /><main className={css.texto}><h1 className="serifa">{titulo}</h1><p className="suave">Atualizado em 23 de dezembro de 2026.</p><p className="aviso">Texto modelo, escrito para este projeto. Revise com um advogado antes de operar com clientes reais.</p>{children}</main><Rodape /></>
);
