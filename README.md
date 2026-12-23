<div align="center">

# Aprova

**SaaS para designers e agências enviarem layouts, receberem comentários fixados na imagem e registrarem a aprovação do cliente.**

![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue?style=flat-square)](LICENSE)

🇧🇷 Português · [🇺🇸 English](README.en.md)

</div>

![Tela de revisão: o layout fictício de uma padaria sobre a mesa cinza, com marcas de corte, marcadores numerados e uma linha fina ligando o comentário 1 ao item da lista](docs/revisao.webp)

> Estúdios, clientes, layouts e textos das imagens são fictícios.

## O problema

Layouts vão por WhatsApp e e-mail, os clientes respondem com prints rabiscados, as versões se misturam e a aprovação final some numa conversa, sem registro de quem aprovou o quê.

## A solução

O cliente abre um link, sem criar conta, clica no ponto da imagem e escreve. Cada envio vira uma versão, com comparação sobreposta ou lado a lado. Ao aprovar, a versão trava e um comprovante em PDF registra nome, e-mail, data, hora, IP e o hash do arquivo.

O visual parte de **"mesa de luz e prova de gráfica"**: cinza neutro em volta da imagem, marcas de corte, lápis vermelho para revisão e verde só no momento da aprovação.

![Comprovante de aprovação desenhado como folha de prova, com marcas de corte e de registro](docs/comprovante.webp)

## Tecnologias

- **Next.js 16**, **React 19** e **TypeScript** estrito, em monorepo com npm workspaces.
- **PostgreSQL** e **Prisma 7**, com migrações versionadas.
- **BullMQ** e **Redis** para miniaturas, páginas de PDF, comprovantes, e-mails agrupados e webhooks. **Server-Sent Events** com Redis para o tempo real.
- Armazenamento **compatível com S3**, com links assinados de 10 a 15 minutos.
- **Stripe** para assinaturas, em modo de teste.
- CSS próprio com tokens em variáveis. Fontes servidas pelo app: Instrument Sans, Instrument Serif e Geist Mono.

Decisões:

- **A trava da aprovação está no banco.** Gatilhos no PostgreSQL recusam mudanças em versões aprovadas e no registro da decisão, mesmo que a aplicação tenha um erro.
- **Isolamento em três camadas:** contexto do estúdio nos serviços, cliente do Prisma que injeta `studio_id` e chaves compostas que impedem referência entre estúdios.
- **SeaweedFS no lugar do MinIO** no desenvolvimento: o MinIO de código aberto foi arquivado e não recebe mais correções. A API é a mesma.
- **O tempo real só avisa que algo mudou.** Cada tela busca os dados de novo com a própria permissão, então revogar um link vale na hora.
- **Os tokens dos links** são procurados por hash e guardados cifrados, para o estúdio poder copiar o link de novo.
- **Webhooks de saída** só vão para endereços públicos, com a verificação feita na própria conexão, contra SSRF.
- **Comentário é texto puro**, com CSP por nonce como segunda barreira.

Limites conhecidos: a identidade do cliente é a que ele informa ao entrar (o comprovante diz isso e não substitui assinatura ICP-Brasil); Asaas, Pix e boleto não foram implementados; os textos legais são modelos.

## Resultado

- **84 testes**: isolamento entre estúdios, travas do banco, limites de plano, links, cobrança, remoção de EXIF e GPS, conversão de PDF e contraste WCAG AA dos tokens.
- **Roteiro no navegador** da tela de revisão em 1280 e 375 px: zoom, área, teclado, pinça, toque longo, aprovação e comparação, sem violações WCAG A/AA no axe e sem erros no console.
- **Roteiro do fluxo completo** com PostgreSQL, Redis, S3 e e-mail reais: cadastro, envio, link do cliente, comentário em tempo real, resumo por e-mail, segunda versão, aprovação e comprovante.
- **Pedidos simultâneos** no PostgreSQL: numeração de versões e comentários, aprovação única e limite do plano.
- Ainda não testados: a imagem Docker e a cobrança com uma conta do Stripe.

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
npm run db:seed           # opcional: demo@aprova.local / demonstracao-1
npm run worker            # em um terminal
npm run dev               # em outro
```

No Windows sem virtualização, `npm run infra:local` substitui `npm run infra`. Extraia antes em `.data/bin` o [Redis](https://github.com/redis-windows/redis-windows/releases), o [SeaweedFS](https://github.com/seaweedfs/seaweedfs/releases) e o [Mailpit](https://github.com/axllent/mailpit/releases).

Sem banco nenhum, `npm run dev` já abre `/`, `/demonstracao` e `/referencia`.

```bash
npm test                  # sem Docker: PostgreSQL embutido no processo
npm run lint && npm run typecheck
npm run build && npm start
npm run e2e:demo          # tela de revisão, sem banco
npm run e2e               # fluxo completo, com infraestrutura e worker
npm run e2e:concorrencia  # pedidos simultâneos, com infraestrutura
```

O painel do dono do SaaS fica em `/admin`: `npm run superadmin -- pessoa@dominio.com`.

## Estrutura

```
apps/web/           painel, área do cliente, landing e API
apps/worker/        processo da fila
packages/core/      regras puras: planos, perfis, geometria, menções
packages/db/        esquema, migrações e cliente com escopo por estúdio
packages/server/    serviços; src/worker só entra no processo da fila
tests/              integração
scripts/e2e/        roteiros no navegador
```

## Licença

[MIT](LICENSE)

---

Feito por **Roberto Belchior** · [Bit & Traço](https://any.bittracos.workers.dev)
