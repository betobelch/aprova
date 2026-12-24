import type { Review } from '@aprova/server';

/** Dados fictícios e respostas locais da demonstração pública: nada sai do navegador. */
// Preenchido só na versão estática (npm run exportar:demo), servida em uma subpasta.
const BASE = process.env.NEXT_PUBLIC_BASE ?? '';
const img = (n: string, width: number, height: number) => ({ index: 0, width, height, url: `${BASE}/amostras/${n}.webp`, thumb: `${BASE}/amostras/${n}-mini.webp` });
const D = (s: string) => new Date(s);
type C = Review['comments'][number];
const c = (number: number, author: string, fromTeam: boolean, x: number, y: number, body: string, extra: Partial<C> = {}): C => ({
  id: `c${number}`, number, page: 0, x, y, w: null, h: null, body, status: 'OPEN', discardReason: null, carried: false, origin: null, author, fromTeam, mine: false,
  createdAt: D(`2026-12-18T1${number}:20:00Z`), assignee: null, attachments: [], replies: [], ...extra,
});
const versoes = [
  { id: 'v2', number: 2, state: 'READY' as const, publishedAt: D('2026-12-18T09:00:00Z'), lockedAt: null, createdAt: D('2026-12-18T09:00:00Z') },
  { id: 'v1', number: 1, state: 'READY' as const, publishedAt: D('2026-12-15T12:00:00Z'), lockedAt: null, createdAt: D('2026-12-15T12:00:00Z') },
];
const base = (n: 1 | 2): Review => ({
  viewer: { kind: 'reviewer', name: 'Ana', canWrite: true },
  piece: { id: 'demo', name: 'Home do site', status: 'WAITING_CLIENT' },
  version: { ...versoes[2 - n]!, note: n === 2 ? 'Título maior, botão mais visível e textos finais dos pães.' : null, error: null, fileName: `home-v${n}.png`, current: n === 2 },
  versions: versoes, pages: [img(`home-v${n}`, 1440, 2280)], decisions: [], team: [], comments: [],
});

export const revisaoInicial = (): Review => ({
  ...base(2),
  comments: [
    c(1, 'Ana', false, 0.052, 0.303, 'O botão pode dizer "Encomendar pão"? É como os clientes falam no balcão.', { w: 0.194, h: 0.036, mine: true, replies: [{ id: 'r1', body: 'Pode. Troco junto com os outros ajustes.', author: 'Lia Prado', fromTeam: true, mine: false, createdAt: D('2026-12-18T14:05:00Z'), attachments: [] }] }),
    c(2, 'Ana', false, 0.36, 0.545, 'Trocar por uma foto do nosso integral, vou mandar hoje.', { mine: true }),
    c(3, 'Beto', false, 0.3, 0.27, 'Texto apagado, difícil de ler no celular.', { status: 'RESOLVED', origin: { version: 1, number: 2 } }),
  ],
});
export const comparacao = [1, 2].map((n) => ({ id: `v${n}`, number: n, createdAt: versoes[2 - n]!.createdAt, pages: base(n as 1 | 2).pages }));

export function criarServidorLocal() {
  const atual = { v1: { ...base(1), comments: [c(1, 'Ana', false, 0.056, 0.15, 'Título pequeno perto da foto.', { status: 'RESOLVED', mine: true }), c(2, 'Beto', false, 0.3, 0.27, 'Texto apagado, difícil de ler no celular.', { carried: true })] }, v2: revisaoInicial() };
  let n = 0;
  return async (path: string, init?: RequestInit): Promise<unknown> => {
    const [tipo, id, acao] = path.split('/');
    const r = atual.v2;
    if (tipo === 'revisao' && !acao) return structuredClone(atual[id as 'v1' | 'v2']);
    if (init?.body instanceof FormData) {
      const f = init.body;
      const texto = String(f.get('texto')).trim();
      if (tipo === 'comentarios') r.comments.find((x) => x.id === id)!.replies.push({ id: `n${++n}`, body: texto, author: 'Ana', fromTeam: false, mine: true, createdAt: new Date(), attachments: [] });
      else {
        const number = Math.max(0, ...r.comments.map((x) => x.number)) + 1;
        r.comments.push({ ...c(number, 'Ana', false, 0, 0, texto, { mine: true }), ...JSON.parse(String(f.get('posicao'))), createdAt: new Date() });
        return { id: `c${number}` };
      }
    } else if (acao === 'decisao') {
      const { type, note } = JSON.parse(String(init!.body));
      const at = new Date();
      r.decisions.unshift({ id: 'd', type, name: 'Ana', note: note || null, createdAt: at, code: 'AP-DEMO', receipt: false });
      if (type === 'APPROVED') { r.version.lockedAt = at; r.versions = r.versions.map((x) => (x.id === 'v2' ? { ...x, lockedAt: at } : x)); }
    }
    return { ok: true };
  };
}
