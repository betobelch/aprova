/* eslint-disable @next/next/no-img-element -- imagens locais já otimizadas */
import Link from 'next/link';
import { bytes, GRACE_DAYS, money, PLAN_IDS, PLANS, TRIAL_DAYS } from '@aprova/core';
import { Cantos } from '@/components/marca';
import { Rodape, Topo } from '@/components/marketing';
import css from '@/components/marketing.module.css';

const PLANOS = PLAN_IDS.map((id) => PLANS[id]);
const LINHAS: Array<[string, (p: (typeof PLANOS)[number]) => string]> = [
  ['Projetos ativos', (p) => String(p.activeProjects)], ['Pessoas na equipe', (p) => String(p.members)], ['Arquivos', (p) => bytes(p.storageBytes)], ['Seu logo e sua cor', (p) => (p.branding ? 'Sim' : 'Não')], ['Clientes e links', () => 'Sem limite'],
];
const DUVIDAS = [
  ['O cliente precisa criar conta?', 'Não. Ele abre o link, informa nome e e-mail e já pode comentar. Se quiser, você coloca senha e data de validade, e pode revogar o link quando precisar.'],
  ['Quais arquivos posso enviar?', 'PNG, JPG, WebP e PDF de até 60 páginas, com até 50 MB. Cada página do PDF vira uma imagem para comentar.'],
  ['A aprovação tem valor jurídico?', 'O comprovante registra nome, e-mail, data, hora, IP e o arquivo exato aprovado. É uma evidência do aceite, mas não é uma assinatura digital com certificado ICP-Brasil.'],
  ['E se eu precisar mudar algo depois de aprovado?', 'A versão aprovada fica travada. Você envia uma nova versão e o cliente aprova de novo. O registro anterior continua guardado.'],
  ['O que acontece quando o teste termina?', 'O estúdio fica somente para leitura até você escolher um plano. Nada é apagado, e seus clientes continuam vendo e respondendo o que já receberam.'],
  ['E se o pagamento falhar?', `Você tem ${GRACE_DAYS} dias para regularizar, com tudo funcionando. Depois disso, fica somente para leitura.`],
];

export default function Inicio() {
  return (
    <>
      <Topo />
      <main>
        <section className={css.abre}>
          <h1 className="serifa">Seu cliente aponta. Você ajusta. Ele aprova.</h1>
          <div><p>Envie o layout por link e receba os comentários no ponto exato da imagem. A aprovação fica registrada, com comprovante em PDF.</p>
            <p className={css.acoes}><Link className="botao cheio grande" href="/cadastro">Testar por {TRIAL_DAYS} dias</Link><Link className="botao grande" href="/demonstracao">Abrir a demonstração</Link></p></div>
        </section>
        <section className={css.mesa} aria-label="Exemplo de revisão">
          <div className={css.prova}><Cantos />
            <div className={css.imagem}><img src="/amostras/home-v2.webp" alt="Layout fictício da home de uma padaria, com dois comentários marcados" width={1440} height={2280} />
              <i style={{ left: '5.2%', top: '58.6%', width: '19.4%', height: '7%' }} /><span className="marcador" style={{ left: '5.2%', top: '58.6%' }}>1</span><span className="marcador" style={{ left: '66%', top: '26%' }}>2</span></div>
            <div className={css.notas}><ol>
              <li><span className="marcador">1</span><div><strong>Ana</strong><p>O botão pode dizer &ldquo;Encomendar pão&rdquo;? É como os clientes falam no balcão.</p></div></li>
              <li><span className="marcador">2</span><div><strong>Beto</strong><p>Essa foto ficou ótima. Só escurecer um pouco o fundo.</p></div></li></ol>
              <p className={css.pe}><Link className="botao" href="/demonstracao">Pedir ajustes</Link><Link className="botao aprovar" href="/demonstracao">Aprovar esta versão</Link></p></div>
          </div>
        </section>
        <div className={css.corpo}>
          <section className={css.bloco}><h2 className="serifa">Do envio ao aceite, num lugar só</h2>
            <ol className={css.passos}>
              <li><h3>Envie a versão</h3><p>Imagem ou PDF. Cada envio vira v1, v2, v3, e o histórico fica guardado. Copie o link e mande ao cliente por onde vocês já conversam.</p></li>
              <li><h3>Receba comentários no lugar certo</h3><p>O cliente clica num ponto ou marca uma área e escreve. Você responde, resolve ou descarta com motivo. Os avisos chegam agrupados, sem um e-mail por comentário.</p></li>
              <li><h3>Registre a aprovação</h3><p>Um botão claro para aprovar e outro para pedir ajustes. A versão aprovada trava, e o comprovante em PDF vai para os dois lados.</p></li>
            </ol></section>
          <section className={`${css.bloco} ${css.duas}`}>
            <div><h2 className="serifa">&ldquo;O que mudou da outra vez?&rdquo;</h2><p>Coloque duas versões uma sobre a outra e arraste para ver a diferença. Os comentários que ficaram abertos passam para a versão seguinte, com a conversa inteira.</p><p><Link href="/demonstracao/comparar">Comparar duas versões na demonstração</Link></p></div>
            <figure><img src="/amostras/post-v1.webp" alt="Post fictício de lançamento de uma focaccia" width={1080} height={1350} loading="lazy" /></figure>
          </section>
          <section className={css.bloco} id="precos"><h2 className="serifa">Preços</h2><p style={{ marginTop: 'var(--e-3)', fontSize: 'var(--t-4)' }}>{TRIAL_DAYS} dias de teste com os limites do plano Estúdio, sem cartão.</p>
            <div className="rolar"><table className={css.precos}><thead><tr><td />{PLANOS.map((p) => <th key={p.id} scope="col">{p.name}<span>{money(p.priceCents)} por mês</span></th>)}</tr></thead>
              <tbody>{LINHAS.map(([t, f]) => <tr key={t}><th scope="row">{t}</th>{PLANOS.map((p) => <td key={p.id}>{f(p)}</td>)}</tr>)}</tbody></table></div>
            <p style={{ marginTop: 'var(--e-5)' }}><Link className="botao cheio grande" href="/cadastro">Criar conta</Link></p></section>
          <section className={css.bloco} id="duvidas"><h2 className="serifa">Dúvidas</h2><div className={css.duvidas}>{DUVIDAS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
        </div>
      </main>
      <Rodape />
    </>
  );
}
