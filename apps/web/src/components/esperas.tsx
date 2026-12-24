/** Telas de carregamento: o mesmo desenho da página, com os lugares marcados, para nada pular quando os dados chegam. */
const Osso = ({ w = '100%', h = 14 }: { w?: number | string; h?: number }) => <span className="osso" style={{ width: w, height: h }} />;
const Tela = ({ children }: { children: React.ReactNode }) => <div aria-busy="true"><p className="so-leitor" role="status">Carregando…</p><div aria-hidden="true">{children}</div></div>;
const Cabeca = ({ botao }: { botao?: boolean }) => <div className="cabeca"><Osso w={180} h={28} />{botao && <Osso w={124} h={36} />}</div>;
const Linhas = ({ n }: { n: number }) => <div className="ossos">{Array.from({ length: n }, (_, i) => <Osso key={i} w={`${92 - (i % 3) * 14}%`} />)}</div>;

export const EsperaPainel = () => (
  <Tela><Cabeca botao /><div className="quadro">{[2, 1, 0, 1].map((n, i) => <section key={i}><Osso w="60%" /><div className="ossos" style={{ marginTop: 'var(--e-4)' }}>{Array.from({ length: n }, (_, j) => <Osso key={j} h={54} />)}</div></section>)}</div><div className="secao"><Osso w={260} /><Linhas n={3} /></div></Tela>
);
export const EsperaLista = () => <Tela><Cabeca /><Linhas n={5} /></Tela>;
export const EsperaPecas = () => <Tela><Cabeca botao /><div className="pecas">{[0, 1, 2].map((i) => <div className="peca" key={i}><span className="mini" /><Osso w="70%" /></div>)}</div></Tela>;
export const EsperaFormulario = () => <Tela><div className="formulario estreito">{[0, 1, 2].map((i) => <div className="campo" key={i}><Osso w={120} /><Osso h={40} /></div>)}<Osso h={36} /></div></Tela>;
/** Revisão: a mesa vazia, com a folha e o painel nos lugares. */
export const EsperaRevisao = () => (
  <div className="mesa-espera" aria-busy="true"><p className="so-leitor" role="status">Abrindo a versão…</p>
    <div aria-hidden="true"><Osso w={160} h={20} /></div><div aria-hidden="true"><i /></div><div aria-hidden="true"><Linhas n={6} /></div></div>
);
