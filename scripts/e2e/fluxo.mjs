// Fluxo completo com infraestrutura real: cadastro, e-mail, envio, link, comentário em tempo real, nova versão e aprovação.
// Precisa de: infraestrutura, migrações, npm run worker e npm start.
import { iniciar } from './comum.mjs';

const BASE = process.env.E2E_BASE ?? 'http://localhost:3300';
const MAIL = process.env.E2E_MAIL ?? 'http://localhost:8125';
const id = Date.now().toString(36);
const dona = `dona-${id}@teste.dev`;
const ana = `ana-${id}@teste.dev`;
async function email(para, assunto, ms = 30000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const { messages = [] } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${para}`)}`)).json();
    const m = messages.find((x) => x.Subject.includes(assunto));
    if (m) return (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`E-mail "${assunto}" não chegou para ${para}`);
}
const t = await iniciar(BASE, 9363);
const c = await iniciar(BASE, 9364);
const tela = { width: 1280, height: 800 };
try {
  await Promise.all([t.tamanho(tela), c.tamanho(tela)]);
  await t.navegar('/cadastro');
  const inicio = Date.now();
  for (const [n, v] of [['studioName', 'Estúdio Teste'], ['name', 'Dona Teste'], ['email', dona], ['password', 'senha-de-teste-1']]) await t.digitar(`[name=${n}]`, v);
  await t.avaliar(`document.querySelector('[name=aceite]').click()`);
  await t.clicar('Criar conta', 'button');
  await t.ate(`location.pathname === '/cadastro/confirme'`);
  await t.navegar((await email(dona, 'Confirme')).Text.match(/https?:\S+token=[\w-]+/)[0]);
  await t.clicar('Confirmar e entrar');
  await t.ate(`location.pathname === '/comecar'`);
  await t.auditar('primeiro projeto');
  for (const [n, v] of [['cliente', 'Padaria Aurora'], ['projeto', 'Site novo'], ['peca', 'Home do site']]) await t.digitar(`[name=${n}]`, v);
  await t.arquivo('[name=arquivo]', 'apps/web/public/amostras/home-v1.webp');
  await t.foto('fluxo-comecar', 1280);
  await t.clicar('Criar projeto e enviar');
  await t.ate(`document.querySelector('[data-pronta="true"]')`, 'versão pronta', 30000);
  await t.clicar('Enviar ao cliente');
  const link = await t.ate(`document.querySelector('dialog[open] input')?.value`, 'link do cliente');
  t.ok('cadastro ao link em menos de dois minutos', Date.now() - inicio < 120000);
  await t.clicar('Fechar');

  await c.navegar(link);
  await c.auditar('entrada do cliente');
  await c.digitar('[name=name]', 'Ana');
  await c.digitar('[name=email]', ana);
  await c.clicar('Ver o layout');
  await c.clicar('Home do site');
  await c.ate(`document.querySelector('[data-pronta="true"]')`, 'imagem para o cliente');
  await c.auditar('revisão do cliente');
  await c.foto('fluxo-cliente', 1280);
  const comentar = async (x, texto) => {
    const img = await c.caixa('[data-pronta]');
    await c.ponto(img.x + img.w * x, img.y + 150);
    await c.digitar('[data-solto] textarea', texto);
    await c.clicar('Comentar', '[data-solto] button');
    await c.ate(`document.body.innerText.includes(${JSON.stringify(texto)}) && !document.querySelector('[data-solto]')`);
  };
  await comentar(0.3, 'Primeiro ajuste');
  await t.ate(`document.body.innerText.includes('Primeiro ajuste')`, 'comentário em tempo real no estúdio', 5000);
  t.ok('estúdio recebe o comentário em tempo real', true);
  await comentar(0.7, 'Segundo ajuste');
  const resumo = await email(dona, '2 novos comentários', 60000);
  t.ok('um e-mail só com os dois comentários', resumo.Text.includes('Primeiro') && resumo.Text.includes('Segundo'));
  await c.clicar('Pedir ajustes');
  await c.clicar('Pedir ajustes', 'dialog[open] button');
  await t.ate(`document.body.innerText.includes('Ana pediu ajustes')`, 'pedido de ajustes em tempo real');

  await t.clicar('Comentário 1');
  await t.clicar('Resolver');
  await t.ate(`document.querySelector('[data-item][data-s="RESOLVED"]')`);
  await t.clicar('Nova versão');
  await t.ate(`document.querySelector('[name=levar]')`, 'opção de levar comentários');
  await t.arquivo('[name=arquivo]', 'apps/web/public/amostras/home-v2.webp');
  await t.clicar('Enviar versão 2');
  await t.ate(`document.querySelector('header select')?.selectedOptions[0].textContent.startsWith('v2') && document.querySelector('[data-pronta="true"]')`, 'v2 pronta', 30000);
  t.ok('só o comentário aberto passou para a v2', await t.avaliar(`document.querySelectorAll('[data-item]').length === 1 && document.body.innerText.includes('Trazido da v1')`));
  await t.clicar('Enviar ao cliente');
  await email(ana, 'versão 2 para revisar');
  t.ok('cliente avisado da nova versão', true);

  await c.navegar(link);
  await c.clicar('Home do site');
  await c.clicar('Aprovar esta versão');
  await c.clicar('Aprovar esta versão', 'dialog[open] button');
  await c.ate(`document.body.innerText.includes('Baixar comprovante')`, 'comprovante pronto', 30000);
  const href = await c.avaliar(`[...document.querySelectorAll('a')].find((a) => a.textContent === 'Baixar comprovante').href`);
  const cookies = (await c.enviar('Network.getCookies', { urls: [BASE] })).cookies.map((k) => `${k.name}=${k.value}`).join('; ');
  const pdf = Buffer.from(await (await fetch(href, { headers: { cookie: cookies } })).arrayBuffer());
  t.ok('comprovante é um PDF', pdf.subarray(0, 5).toString() === '%PDF-');
  t.ok('sem sessão, o comprovante não abre', (await fetch(href)).status === 401);
  for (const para of [dona, ana]) t.ok(`comprovante em anexo para ${para.split('-')[0]}`, (await email(para, para === dona ? 'aprovada' : 'Comprovante')).Attachments.length === 1);
  await c.foto('fluxo-aprovada', 1280);
  for (const [rota, nome] of [['/painel', 'painel'], ['/projetos', 'projetos'], ['/configuracoes', 'estudio'], ['/configuracoes/equipe', 'equipe'], ['/configuracoes/integracoes', 'integracoes'], ['/configuracoes/plano', 'plano']]) {
    await t.navegar(rota);
    await t.auditar(nome);
    await t.foto(`fluxo-${nome}`, 1280, true);
  }
  t.ok('/admin não existe para quem não é administrador', (await t.avaliar(`fetch('/admin').then((r) => r.status)`)) === 404);
  t.erros.splice(0, t.erros.length, ...t.erros.filter((e) => !/admin/.test(e)));
} catch (e) {
  t.ok(e.message, false);
  await t.foto('fluxo-falha-estudio', 1280);
  await c.foto('fluxo-falha-cliente', 1280);
}
t.ok('nenhum erro no console do cliente', c.erros.length === 0, c.erros);
await c.fechar();
await t.fim();
