import { can, resolveAccess } from '@aprova/core';
import { signedUrl } from '@aprova/server';
import { salvarEstudio } from '@/app/acoes/estudio';
import { Campo, Formulario } from '@/components/formulario';
import { requireContext } from '@/lib/auth';

export const metadata = { title: 'Estúdio' };
export default async function Estudio() {
  const { ctx, studio } = await requireContext();
  if (!can(ctx.role, 'studio:manage')) return <p>Você faz parte de <strong>{studio.name}</strong>. Só o dono muda os dados do estúdio.</p>;
  const { plan } = resolveAccess(studio);
  const logo = studio.logoKey ? await signedUrl(studio.logoKey) : null;
  return (
    <div className="estreito">
      <Formulario action={salvarEstudio} enviar="Salvar">
        <Campo nome="name" rotulo="Nome do estúdio" padrao={studio.name} />
        {plan.branding ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <div><p className="rotulo">Logo atual</p><img src={logo} alt={`Logo de ${studio.name}`} style={{ maxHeight: 48, margin: 'var(--e-2) 0' }} /><label className="marcar"><input type="checkbox" name="removerLogo" /> Remover o logo</label></div>}
            <Campo nome="logo" rotulo="Logo" type="file" accept="image/png,image/jpeg,image/webp" dica="PNG, JPG ou WebP, até 2 MB. Aparece na área do cliente." />
            <Campo nome="brandColor" rotulo="Cor da marca" padrao={studio.brandColor ?? ''} placeholder="#1C1C1A" dica="Usada num filete no topo da área do cliente. Os botões não mudam, para continuarem legíveis." />
          </>
        ) : <><input type="hidden" name="brandColor" value="" /><p className="aviso">Logo e cor na área do cliente fazem parte dos planos Estúdio e Agência.</p></>}
      </Formulario>
    </div>
  );
}
