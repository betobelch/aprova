import { COMMENT_STATUS_LABELS, PIECE_STATUS_LABELS, PIECE_STATUSES } from '@aprova/core';
import { Cantos, Logo, Registro } from '@/components/marca';
import { EsperaFormulario, EsperaPainel, EsperaPecas } from '@/components/esperas';
import { AmostraDialogo, AmostraFalha } from './amostras';

export const metadata = { title: 'Referência de componentes', robots: { index: false } };
const CORES = [['Papel', 'papel'], ['Folha', 'folha'], ['Mesa de luz', 'mesa'], ['Linha', 'linha'], ['Tinta', 'tinta'], ['Tinta secundária', 'tinta-2'], ['Lápis de revisão', 'revisao'], ['Revisão, texto', 'revisao-texto'], ['Aprovação', 'aprovado']];
const TIPOS = [['--t-7', 'fonte-titulo', 'Home do site'], ['--t-6', 'fonte', 'Título de página'], ['--t-4', 'fonte', 'Texto de leitura e botões grandes'], ['--t-3', 'fonte', 'Texto da interface'], ['--t-1', 'fonte-mono', 'v3 · 18 dez · 1440 × 2280']];

/** Página interna: todos os componentes e estados num lugar só, com as mesmas classes usadas no produto. */
export default function Referencia() {
  return (
    <>
      <header className="topo"><Logo /><strong>Referência de componentes</strong></header>
      <main className="miolo">
        <section><div className="cabeca"><h1>Mesa de luz e prova de gráfica</h1></div><p className="estreito">A imagem do cliente é a protagonista. A interface fica em volta: linhas de 1 px, cantos quase retos, nenhuma sombra. Vermelho é revisão, verde é só aprovação, e as tintas de processo aparecem apenas nas marcas de registro.</p></section>
        <section className="secao"><h2>Cores</h2><div className="pecas" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>{CORES.map(([n, t]) => <div key={t}><div style={{ height: 72, background: `var(--${t})`, border: '1px solid var(--linha)' }} /><strong>{n}</strong><br /><code className="mono suave">--{t}</code></div>)}</div></section>
        <section className="secao"><h2>Tipografia</h2>{TIPOS.map(([s, f, t]) => <p key={s} style={{ fontSize: `var(${s})`, fontFamily: `var(--${f})`, marginBottom: 'var(--e-3)', lineHeight: 1.2 }}>{t}</p>)}</section>
        <section className="secao"><h2>Espaço</h2>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <div key={n} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 6 }}><code className="mono suave">--e-{n}</code><span style={{ width: `var(--e-${n})`, height: 10, background: 'var(--tinta)' }} /></div>)}</section>
        <section className="secao"><h2>Botões</h2><div className="linha-form"><button className="botao">Padrão</button><button className="botao cheio">Principal</button><button className="botao aprovar">Aprovar esta versão</button><button className="botao perigo">Excluir</button><button className="botao nu">Discreto</button><button className="botao" disabled>Indisponível</button><button className="botao grande">Grande</button></div></section>
        <section className="secao"><h2>Campos</h2><div className="linha-form estreito" style={{ alignItems: 'start' }}><div className="campo"><label htmlFor="a">Com dica</label><input id="a" className="entrada" placeholder="Site novo" /><span className="dica">Texto de apoio.</span></div><div className="campo"><label htmlFor="b">Com erro</label><input id="b" className="entrada" aria-invalid defaultValue="ana@" aria-describedby="b-e" /><span className="erro" id="b-e">Informe um e-mail válido.</span></div></div></section>
        <section className="secao"><h2>Avisos</h2><div className="formulario estreito"><p className="aviso">Informação neutra.</p><p className="aviso ruim">O arquivo passa de 50 MB.</p><p className="aviso bom">Versão 3 aprovada por Ana em 18/12 às 14h32.</p></div></section>
        <section className="secao"><h2>Marcadores, versão e situação</h2>
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>{(['OPEN', 'RESOLVED', 'DISCARDED'] as const).map((s, i) => <span key={s} style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><span className="marcador" data-s={s}>{i + 1}</span>{COMMENT_STATUS_LABELS[s]}</span>)}</p>
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: 16, margin: 'var(--e-4) 0' }}><span className="carimbo">v3 · 18 dez</span><span className="carimbo verde">v3 · aprovada</span></p>
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>{PIECE_STATUSES.map((s) => <span key={s} className="situacao" data-s={s}>{PIECE_STATUS_LABELS[s]}</span>)}</p></section>
        <section className="secao"><h2>Marcas de corte e de registro</h2><div style={{ background: 'var(--mesa)', padding: 48, display: 'flex', gap: 64, alignItems: 'center', flexWrap: 'wrap' }}><div style={{ position: 'relative', width: 160, height: 200, background: 'var(--folha)' }}><Cantos /></div><Registro size={48} /></div></section>
        <section className="secao"><h2>Diálogo, vazio e envio</h2><div className="formulario estreito"><AmostraDialogo /><p className="vazio">Nenhuma peça ainda. Adicione a primeira abaixo.</p><div className="soltar"><strong>Arraste o arquivo ou clique para escolher</strong><span className="mono suave">PNG, JPG, WebP ou PDF, até 50 MB</span></div><progress value={0.6} aria-label="Exemplo de progresso" /></div></section>
        <section className="secao"><h2>Carregamento</h2><div className="formulario" style={{ gap: 'var(--e-7)' }}><EsperaPainel /><EsperaPecas /><EsperaFormulario /></div></section>
        <section className="secao"><h2>Erro de tela</h2><AmostraFalha /></section>
      </main>
    </>
  );
}
