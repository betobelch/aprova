import Link from 'next/link';
import { dateTime } from '@aprova/core';
import { listLinks } from '@aprova/server';
import { comecarDemonstracao } from '@/app/acoes/demonstracao';
import { Formulario } from '@/components/formulario';
import { Folha, Logo } from '@/components/marca';
import { db, getContext, getSession } from '@/lib/auth';
import { DoisLados } from './dois-lados';
import css from './experimentar.module.css';

export const metadata = { title: 'Demonstração' };
export default async function Experimentar() {
  const ctx = await getContext();
  const studio = ctx && (await db.studio.findUnique({ where: { id: ctx.studioId } }));
  const ate = studio?.demoExpiresAt;
  if (!ctx || !ate || ate <= new Date()) {
    const sessao = await getSession();
    return (
      <Folha titulo="Veja os dois lados">
        <p>De um lado, o que o cliente vê. Do outro, o painel do estúdio. Comente na imagem e acompanhe o painel mudar na hora.</p>
        {sessao && !ate && <p className="aviso">Você está na sua conta. Abrir a demonstração sai dela neste navegador.</p>}
        <Formulario action={comecarDemonstracao} enviar="Abrir a demonstração" variante="cheio grande"><p className="suave">O estúdio, os clientes e os layouts são fictícios. Você recebe uma cópia só sua, apagada depois de 2 horas.</p></Formulario>
      </Folha>
    );
  }
  const projeto = await db.project.findFirstOrThrow({ where: { studioId: ctx.studioId, client: { name: 'Padaria Aurora' } }, include: { pieces: { orderBy: { createdAt: 'asc' }, take: 1 } } });
  const link = (await listLinks(db, ctx, projeto.id)).find((l) => l.url);
  return (
    <div className={css.tela}>
      <header className={css.topo}><Logo /><p className="suave so-largo">Demonstração. Sua cópia é apagada em {dateTime(ate)}.</p>
        <Formulario className={css.reiniciar} action={comecarDemonstracao} enviar="Recomeçar" variante="nu" /><Link className="botao cheio" href="/cadastro">Criar conta</Link></header>
      <DoisLados cliente={link?.url ? `${new URL(link.url).pathname}/${projeto.pieces[0]!.id}` : '/r/encerrado'} />
    </div>
  );
}
