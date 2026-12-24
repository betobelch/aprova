/** Conteúdo fictício da demonstração. Nenhuma pessoa, marca ou empresa real. Horas contadas para trás a partir de agora. */
type Item = {
  who: string; team?: boolean; at: number; body: string; x: number; y: number; w?: number; h?: number;
  status?: 'RESOLVED' | 'DISCARDED'; reason?: string; assignee?: 'lia' | 'davi';
  /** Número deste comentário na versão anterior, quando ele foi levado adiante. */
  from?: number; replies?: Array<{ who: string; team?: boolean; at: number; body: string }>;
};
type DemoVersion = { image: string; at: number; note?: string; comments: Item[]; decision?: { type: 'APPROVED' | 'CHANGES_REQUESTED'; at: number; note?: string } };
export type DemoProject = { client: string; name: string; reviewer: string; pieces: Array<{ name: string; status: 'WAITING_CLIENT' | 'CHANGES_REQUESTED' | 'APPROVED'; versions: DemoVersion[] }> };

export const DEMO_STUDIO = { name: 'Estúdio Prado', color: '#1F4E79' };
export const DEMO_TEAM = { lia: 'Lia Prado', davi: 'Davi Reis' };
const lia = DEMO_TEAM.lia;
const davi = DEMO_TEAM.davi;
const BOTAO = { x: 0.052, y: 0.303, w: 0.194, h: 0.036 };

export const DEMO_PROJECTS: DemoProject[] = [
  {
    client: 'Padaria Aurora', name: 'Site e lançamento', reviewer: 'Ana',
    pieces: [
      {
        name: 'Home do site', status: 'WAITING_CLIENT',
        versions: [
          {
            image: 'home-v1', at: 150, decision: { type: 'CHANGES_REQUESTED', at: 146, note: 'No caminho certo. Faltam os textos.' },
            comments: [
              { who: 'Ana', at: 148, body: 'O título podia ser maior. Está perdido ao lado da foto.', x: 0.056, y: 0.12, status: 'RESOLVED', assignee: 'lia' },
              { who: 'Ana', at: 147.8, body: 'Texto apagado, difícil de ler no celular.', x: 0.3, y: 0.27, status: 'RESOLVED', assignee: 'lia' },
              { who: 'Ana', at: 147.5, body: 'O botão pode dizer "Encomendar pão"? É como os clientes falam no balcão.', ...BOTAO, assignee: 'davi' },
            ],
          },
          {
            image: 'home-v2', at: 78, note: 'Título maior, texto mais escuro e descrição dos pães.', decision: { type: 'CHANGES_REQUESTED', at: 72 },
            comments: [
              { who: 'Ana', at: 147.5, body: 'O botão pode dizer "Encomendar pão"? É como os clientes falam no balcão.', ...BOTAO, assignee: 'davi', from: 3, status: 'RESOLVED', replies: [{ who: davi, team: true, at: 70, body: 'Pode. Vai na próxima versão.' }] },
              { who: 'Ana', at: 73, body: 'Nosso integral é bem mais escuro do que esse.', x: 0.36, y: 0.545, assignee: 'davi' },
            ],
          },
          {
            image: 'home-v3', at: 5, note: 'Botão com o texto combinado e telefone no rodapé.',
            comments: [
              { who: 'Ana', at: 73, body: 'Nosso integral é bem mais escuro do que esse.', x: 0.36, y: 0.545, assignee: 'davi', from: 2, replies: [{ who: davi, team: true, at: 4.5, body: 'Escureci um pouco nesta versão. Ficou parecido?' }] },
              { who: 'Ana', at: 3, body: 'A partir de janeiro, as encomendas vão só até as 17h.', x: 0.052, y: 0.745, w: 0.38, h: 0.07 },
            ],
          },
        ],
      },
      {
        name: 'Post de lançamento', status: 'APPROVED',
        versions: [
          { image: 'post-v1', at: 122, decision: { type: 'CHANGES_REQUESTED', at: 120 }, comments: [{ who: 'Ana', at: 120.5, body: 'Falta dizer o dia e o horário.', x: 0.5, y: 0.21, status: 'RESOLVED', assignee: 'lia' }] },
          {
            image: 'post-v2', at: 98, note: 'Com dia e horário.', decision: { type: 'CHANGES_REQUESTED', at: 95 },
            comments: [
              { who: 'Ana', at: 95.6, body: 'O horário está pequeno para quem vê no celular.', x: 0.27, y: 0.175, w: 0.46, h: 0.045, status: 'RESOLVED', assignee: 'lia' },
              { who: 'Ana', at: 95.4, body: 'Dá para colocar o preço?', x: 0.82, y: 0.9, status: 'DISCARDED', reason: 'O preço muda por tamanho. Combinamos de deixar só na legenda do post.' },
            ],
          },
          { image: 'post-v3', at: 52, note: 'Fundo vinho e horário maior.', decision: { type: 'APPROVED', at: 49, note: 'Ficou ótimo. Pode publicar no sábado.' }, comments: [] },
        ],
      },
    ],
  },
  {
    client: 'Livraria Maré', name: 'Identidade visual', reviewer: 'Caio',
    pieces: [
      {
        name: 'Logo', status: 'CHANGES_REQUESTED',
        versions: [
          { image: 'logo-v1', at: 170, decision: { type: 'CHANGES_REQUESTED', at: 166 }, comments: [{ who: 'Caio', at: 166.5, body: 'Gostei do livro, mas falta alguma coisa de mar.', x: 0.38, y: 0.3, w: 0.24, h: 0.26, status: 'RESOLVED', assignee: 'lia' }] },
          { image: 'logo-v2', at: 100, note: 'As páginas viraram onda.', decision: { type: 'CHANGES_REQUESTED', at: 97 }, comments: [{ who: 'Caio', at: 97.3, body: 'A onda ficou boa. O nome está muito fino para a fachada.', x: 0.5, y: 0.74, status: 'RESOLVED', assignee: 'lia' }] },
          {
            image: 'logo-v3', at: 27, note: 'Nome com mais peso e azul mais fechado.', decision: { type: 'CHANGES_REQUESTED', at: 22, note: 'Quase lá.' },
            comments: [
              { who: 'Caio', at: 22.6, body: 'Dá para ver uma versão em branco, para a fachada azul?', x: 0.5, y: 0.42, assignee: 'lia', replies: [{ who: lia, team: true, at: 20, body: 'Dá. Mando junto com a próxima.' }] },
              { who: 'Caio', at: 22.4, body: '"Livros e café" pode ficar um pouco maior.', x: 0.36, y: 0.825, w: 0.28, h: 0.06 },
            ],
          },
        ],
      },
    ],
  },
];
