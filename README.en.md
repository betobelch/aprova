<div align="center">

# Aprova

**A SaaS for designers and agencies to share layouts, get comments pinned to the image and record client approval.**

![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
[![CI](https://github.com/betobelch/aprova/actions/workflows/ci.yml/badge.svg)](https://github.com/betobelch/aprova/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

[🇧🇷 Português](README.md) · 🇺🇸 English

</div>

![The client comments on the image and approves; next to it, the studio dashboard changes right away](docs/demonstracao.gif)

> Studios, clients, layouts and texts in the images are fictional. The interface is in Brazilian Portuguese.

## The problem

Layouts travel through WhatsApp and email, clients reply with scribbled screenshots, versions get mixed up, and the final approval is lost in a chat with no record of who approved what.

## The solution

The client opens a link, with no account, clicks a point on the image and writes. Every upload becomes a version, with overlay or side-by-side comparison. On approval the version locks, and a PDF receipt records name, email, date, time, IP and file hash.

![Review screen: a fictional bakery layout on a grey light table, with crop marks, numbered pins and a thin line linking comment 1 to its list item](docs/revisao.webp)

![Studio dashboard with pieces by status and open comments by assignee](docs/painel.webp)

![On a phone: client area, team screen and dashboard](docs/celular.webp)

![Approval receipt drawn as a proof sheet, with crop and registration marks](docs/comprovante.webp)

## Technologies

- **Next.js 16**, **React 19** and strict **TypeScript**, in an npm workspaces monorepo.
- **PostgreSQL** and **Prisma 7**, with versioned migrations.
- **BullMQ** and **Redis** for thumbnails, PDF pages, receipts, grouped emails and webhooks. **Server-Sent Events** over Redis for real time.
- **S3-compatible** storage, with signed links lasting 10 to 15 minutes.
- **Stripe** subscriptions, in test mode.
- Custom CSS with tokens as variables. Self-hosted fonts: Instrument Sans, Instrument Serif and Geist Mono.

### Architecture

```mermaid
flowchart LR
  E[Team] --> W
  C[Client, by link] --> W
  W[Next.js<br/>pages and API] --> P[(PostgreSQL)]
  W -->|jobs| Q[(Redis<br/>BullMQ)]
  Q --> F[Worker]
  F --> P
  F --> S[(S3)]
  W --> S
  F -->|emails and webhooks| M[SMTP, Slack, Discord, n8n]
  Q -.->|real time| W
  B[Stripe] -->|webhooks| W
```

### Technical decisions

- **The approval lock lives in the database.** PostgreSQL triggers reject changes to approved versions and to the decision record, even if the application has a bug.
- **Three layers of isolation:** studio context in services, a Prisma client that injects `studio_id`, and composite keys that prevent cross-studio references.
- **Server-Sent Events instead of WebSocket:** only the server speaks, and it works through any HTTP proxy. The signal just says "changed"; each screen fetches data with its own permission, so revoking a link takes effect immediately.
- **SeaweedFS instead of MinIO** in development: open-source MinIO was archived and no longer gets fixes. The API is the same.
- **Stripe instead of Asaas:** it has a full test mode with no company registration. Pix and boleto are left for later.
- **A copy per demo visitor:** each one gets their own fictional studio, deleted after 2 hours, instead of a public studio everyone edits.
- **Link tokens** are looked up by hash and stored encrypted, so the studio can copy the link again.
- **Outgoing webhooks** only reach public addresses, checked on the connection itself, against SSRF.
- **Comments are plain text**, with a nonce-based CSP as a second barrier.

### Design decisions

- **Light table and print proof:** neutral grey around the image so it does not affect the layout's colors, crop marks in the corners, and the version as a stamp ("v3 · 18 dez").
- **Color with a job:** red means review and green only means approval. Cyan, magenta and yellow appear only in registration marks.
- **Instrument Sans** for the interface, **Instrument Serif** for marketing titles and the receipt, **Geist Mono** for versions, dates and dimensions.
- **Pins keep their size while zooming**, and a thin line links the selected one to its list item.
- **On phones, a long press drops the pin**, so panning and zooming stay free. The list starts collapsed.
- Tokens live in `apps/web/src/styles/tokens.css`, with contrast checked by a test. Components and states are at `/referencia`.

### Limitations

- The client's identity is whatever they type on entry. The receipt says so, and it does not replace an ICP-Brasil signature.
- Asaas, Pix and boleto are not implemented. The legal texts are templates and the prices are a proposal.
- `npm audit` flags dependencies of the Prisma 7 migration tool; the fix requires Prisma 8.

## Result

- **88 unit and integration tests**: comment positioning, versions, plan limits, studio isolation, database locks, links, billing, EXIF and GPS removal, PDF conversion, demo and WCAG AA contrast of the tokens.
- **13 Playwright scripts** against real PostgreSQL, Redis, S3 and email: the flow from sign-up to receipt, the real-time demo, and the screens at 1280, 768 and 375 px, with no WCAG A/AA violations in axe and no console errors.
- **Simultaneous requests** on PostgreSQL: version and comment numbering, single approval and plan limits.
- **On every push, GitHub repeats all of this**, builds the Docker image, starts the system with Compose and checks that it responds.
- Not tested yet: the deploy template and billing against a Stripe account.

## Running it

With Docker:

```bash
cp .env.example .env      # fill in APP_SECRET: openssl rand -hex 32
docker compose up --build
```

App at http://localhost:3300 and emails at http://localhost:8125.

For development:

```bash
npm install
npm run db:generate
npm run infra             # PostgreSQL, Redis, S3 and email in Docker
npm run db:migrate
npm run db:seed           # demo data: dona@exemplo.test / demonstracao-1
npm run worker            # in one terminal
npm run dev               # in another
```

On Windows without virtualization, `npm run infra:local` replaces `npm run infra`. First extract [Redis](https://github.com/redis-windows/redis-windows/releases), [SeaweedFS](https://github.com/seaweedfs/seaweedfs/releases) and [Mailpit](https://github.com/axllent/mailpit/releases) into `.data/bin`.

With no database at all, `npm run dev` already serves `/`, `/demonstracao` and `/referencia`. The full demo, at `/experimentar`, needs the infrastructure and the worker.

The review screen is also [live, no sign-up](https://any.bittracos.workers.dev/demos/aprova/), with fictional data that stays in the browser. It is the files-only version built by `npm run exportar:demo`; accounts, dashboard and receipt are not part of it.

```bash
npm test                  # no Docker: PostgreSQL embedded in the process
npm run lint && npm run typecheck
npm run build && npm start
npm run e2e:tela          # review screen, no database
npm run e2e               # full flow, with infrastructure and worker
npm run e2e:concorrencia  # simultaneous requests, with infrastructure
```

The SaaS owner's panel is at `/admin`: `npm run superadmin -- person@domain.com`.

### Environment variables

| Variable | Purpose |
|---|---|
| `APP_URL` | Public address, used in links and cookies |
| `APP_SECRET` | Encrypts link tokens and webhook secrets |
| `DATABASE_URL`, `REDIS_URL` | PostgreSQL and Redis |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Storage; the public endpoint is the one browsers can reach |
| `SMTP_URL`, `MAIL_FROM` | Outgoing email |
| `DIGEST_WINDOW_SECONDS` | Window that groups comments into one email |
| `PROXY_HOPS` | Trusted proxies in front of the app; sets the IP recorded on approval |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` | Billing, in test mode; when empty, the plan screen says so |

### Deploy

`render.yaml` is a template for Render, with app, worker, PostgreSQL and Redis. It creates paid services and has not been run yet.

## Structure

```
apps/web/           dashboard, client area, landing page and API
apps/worker/        queue process
packages/core/      pure rules: plans, roles, geometry, mentions
packages/db/        schema, migrations and studio-scoped client
packages/server/    services; src/worker is only loaded by the queue process
tests/              integration
e2e/                Playwright scripts
scripts/            demo data, sample layouts and GIF
```

## Next versions

Live website review from screenshots, a Figma plugin, video, Pix and boleto.

## License

[MIT](LICENSE)

---

Made by **Roberto Belchior** · [Bit & Traço](https://any.bittracos.workers.dev)
