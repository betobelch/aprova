<div align="center">

# Aprova

**SaaS para designers e agências enviarem layouts, receberem comentários fixados na imagem e registrarem a aprovação do cliente.**

![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
[![CI](https://github.com/betobelch/aprova/actions/workflows/ci.yml/badge.svg)](https://github.com/betobelch/aprova/actions/workflows/ci.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue?style=flat-square)](LICENSE)

🇧🇷 Português · [🇺🇸 English](README.en.md)

</div>

![O cliente comenta na imagem e aprova; ao lado, o painel do estúdio muda na hora](docs/demonstracao.gif)

> Estúdios, clientes, layouts e textos das imagens são fictícios.

## O problema

Layouts vão por WhatsApp e e-mail, os clientes respondem com prints rabiscados, as versões se misturam e a aprovação final some numa conversa, sem registro de quem aprovou o quê.

## A solução

O cliente abre um link, sem criar conta, clica no ponto da imagem e escreve. Cada envio vira uma versão, com comparação sobreposta ou lado a lado. Ao aprovar, a versão trava e um comprovante em PDF registra nome, e-mail, data, hora, IP e o hash do arquivo.

![Tela de revisão: o layout fictício de uma padaria sobre a mesa cinza, com marcas de corte, marcadores numerados e uma linha fina ligando o comentário 1 ao item da lista](docs/revisao.webp)

![Painel do estúdio com as peças por situação e os comentários abertos por responsável](docs/painel.webp)

![No celular: área do cliente, tela da equipe e painel](docs/celular.webp)

![Comprovante de aprovação desenhado como folha de prova, com marcas de corte e de registro](docs/comprovante.webp)

## Tecnologias

- **Next.js 16**, **React 19** e **TypeScript** estrito, em monorepo com npm workspaces.
- **PostgreSQL** e **Prisma 7**, com migrações versionadas.
- **BullMQ** e **Redis** para miniaturas, páginas de PDF, comprovantes, e-mails agrupados e webhooks. **Server-Sent Events** com Redis para o tempo real.
- Armazenamento **compatível com S3**, com links assinados de 10 a 15 minutos.
- **Stripe** para assinaturas, em modo de teste.
- CSS próprio com tokens em variáveis. Fontes servidas pelo app: Instrument Sans, Instrument Serif e Geist Mono.

### Arquitetura

```mermaid
flowchart LR
  E[Equipe] --> W
  C[Cliente, por link] --> W
  W[Next.js<br/>páginas e API] --> P[(PostgreSQL)]
  W -->|trabalhos| Q[(Redis<br/>BullMQ)]
  Q --> F[Fila]
  F --> P
  F --> S[(S3)]
  W --> S
  F -->|e-mails e webhooks| M[SMTP, Slack, Discord, n8n]
  Q -.->|tempo real| W
  B[Stripe] -->|webhooks| W
```

### Decisões técnicas

- **A trava da aprovação está no banco.** Gatilhos no PostgreSQL recusam mudanças em versões aprovadas e no registro da decisão, mesmo que a aplicação tenha um erro.
- **Isolamento em três camadas:** contexto do estúdio nos serviços, cliente do Prisma que injeta `studio_id` e chaves compostas que impedem referência entre estúdios.
- **Server-Sent Events em vez de WebSocket:** só o servidor avisa, e passa por qualquer proxy HTTP. O sinal diz apenas "mudou"; cada tela busca os dados com a própria permissão, então revogar um link vale na hora.
- **SeaweedFS no lugar do MinIO** no desenvolvimento: o MinIO de código aberto foi arquivado e não recebe mais correções. A API é a mesma.
- **Stripe em vez de Asaas:** tem modo de teste completo sem CNPJ. Pix e boleto ficaram para depois.
- **Demonstração por cópia:** cada visitante recebe o próprio estúdio fictício, apagado depois de 2 horas, em vez de um estúdio público que todos editam.
- **Os tokens dos links** são procurados por hash e guardados cifrados, para o estúdio poder copiar o link de novo.
- **Webhooks de saída** só vão para endereços públicos, com a verificação feita na própria conexão, contra SSRF.
- **Comentário é texto puro**, com CSP por nonce como segunda barreira.

### Decisões de design

- **Mesa de luz e prova de gráfica:** cinza neutro em volta da imagem para não interferir nas cores do layout, marcas de corte nos cantos e a versão como carimbo ("v3 · 18 dez").
- **Cor com função:** vermelho é revisão e verde é só aprovação. Ciano, magenta e amarelo aparecem apenas nas marcas de registro.
- **Instrument Sans** na interface, **Instrument Serif** nos títulos de marketing e no comprovante, **Geist Mono** em versões, datas e dimensões.
- **O marcador não muda de tamanho com o zoom**, e uma linha fina liga o selecionado ao item da lista.
- **No celular, toque longo marca o ponto**, para arrastar e ampliar continuarem livres. A lista começa recolhida.
- Tokens em `apps/web/src/styles/tokens.css`, com o contraste conferido por teste. Componentes e estados em `/referencia`.

### Limitações

- A identidade do cliente é a que ele informa ao entrar. O comprovante diz isso e não substitui assinatura ICP-Brasil.
- Asaas, Pix e boleto não foram implementados. Os textos legais são modelos e os preços são uma proposta.
- `npm audit` aponta falhas em dependências da ferramenta de migração do Prisma 7; a correção pede o Prisma 8.

## Resultado

- **88 testes** unitários e de integração: posição dos comentários, versões, limites de plano, isolamento entre estúdios, travas do banco, links, cobrança, remoção de EXIF e GPS, conversão de PDF, demonstração e contraste WCAG AA dos tokens.
- **13 roteiros no Playwright** com PostgreSQL, Redis, S3 e e-mail reais: o fluxo do cadastro ao comprovante, a demonstração em tempo real e as telas em 1280, 768 e 375 px, sem violações WCAG A/AA no axe e sem erros no console.
- **Pedidos simultâneos** no PostgreSQL: numeração de versões e comentários, aprovação única e limite do plano.
- **A cada push, o GitHub repete tudo isso**, monta a imagem Docker, sobe o sistema com o Compose e confere se ele responde.
- Ainda não testados: o modelo de deploy e a cobrança com uma conta do Stripe.

## Como rodar

Com Docker:

```bash
cp .env.example .env      # preencha APP_SECRET: openssl rand -hex 32
docker compose up --build
```

Aplicação em http://localhost:3300 e e-mails em http://localhost:8125.

Para desenvolver:

```bash
npm install
npm run db:generate
npm run infra             # PostgreSQL, Redis, S3 e e-mail no Docker
npm run db:migrate
npm run db:seed           # dados de demonstração: dona@exemplo.test / demonstracao-1
npm run worker            # em um terminal
npm run dev               # em outro
```

No Windows sem virtualização, `npm run infra:local` substitui `npm run infra`. Extraia antes em `.data/bin` o [Redis](https://github.com/redis-windows/redis-windows/releases), o [SeaweedFS](https://github.com/seaweedfs/seaweedfs/releases) e o [Mailpit](https://github.com/axllent/mailpit/releases).

Sem banco nenhum, `npm run dev` já abre `/`, `/demonstracao` e `/referencia`. A demonstração completa, em `/experimentar`, precisa da infraestrutura e da fila.

A tela de revisão também está [no ar, sem cadastro](https://any.bittracos.workers.dev/demos/aprova/), com dados fictícios que ficam no navegador. É a versão só de arquivos gerada por `npm run exportar:demo`; contas, painel e comprovante não fazem parte dela.

```bash
npm test                  # sem Docker: PostgreSQL embutido no processo
npm run lint && npm run typecheck
npm run build && npm start
npm run e2e:tela          # tela de revisão, sem banco
npm run e2e               # fluxo completo, com infraestrutura e worker
npm run e2e:concorrencia  # pedidos simultâneos, com infraestrutura
```

O painel do dono do SaaS fica em `/admin`: `npm run superadmin -- pessoa@dominio.com`.

### Variáveis de ambiente

| Variável | Para que serve |
|---|---|
| `APP_URL` | Endereço público, usado nos links e nos cookies |
| `APP_SECRET` | Cifra tokens de link e segredos de webhook |
| `DATABASE_URL`, `REDIS_URL` | PostgreSQL e Redis |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Armazenamento; o endereço público é o que o navegador enxerga |
| `SMTP_URL`, `MAIL_FROM` | Envio de e-mails |
| `DIGEST_WINDOW_SECONDS` | Janela que agrupa comentários em um e-mail |
| `PROXY_HOPS` | Proxies confiáveis na frente da aplicação; define o IP registrado na aprovação |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` | Cobrança, em modo de teste; vazias, a tela de plano avisa |

### Deploy

`render.yaml` é um modelo para o Render, com aplicação, fila, PostgreSQL e Redis. Ele cria serviços pagos e ainda não foi executado.

## Estrutura

```
apps/web/           painel, área do cliente, landing e API
apps/worker/        processo da fila
packages/core/      regras puras: planos, perfis, geometria, menções
packages/db/        esquema, migrações e cliente com escopo por estúdio
packages/server/    serviços; src/worker só entra no processo da fila
tests/              integração
e2e/                roteiros do Playwright
scripts/            dados de demonstração, layouts de exemplo e GIF
```

## Próximas versões

Revisão de sites ao vivo por captura de tela, plugin para Figma, vídeos, Pix e boleto.

## Licença

[MIT](LICENSE)

---

Feito por **Roberto Belchior** · [Bit & Traço](https://any.bittracos.workers.dev)
