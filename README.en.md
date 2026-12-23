<div align="center">

# Aprova

**A SaaS for designers and agencies to share layouts, get comments pinned to the image and record client approval.**

![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
[![MIT License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

[🇧🇷 Português](README.md) · 🇺🇸 English

</div>

![Review screen: a fictional bakery layout on a grey light table, with crop marks, numbered pins and a thin line linking comment 1 to its list item](docs/revisao.webp)

> Studios, clients, layouts and texts in the images are fictional. The interface is in Brazilian Portuguese.

## The problem

Layouts travel through WhatsApp and email, clients reply with scribbled screenshots, versions get mixed up, and the final approval is lost in a chat with no record of who approved what.

## The solution

The client opens a link, with no account, clicks a point on the image and writes. Every upload becomes a version, with overlay or side-by-side comparison. On approval the version locks, and a PDF receipt records name, email, date, time, IP and file hash.

The look comes from **"light table and print proof"**: neutral grey around the image, crop marks, red pencil for review, and green only at the moment of approval.

![Approval receipt drawn as a proof sheet, with crop and registration marks](docs/comprovante.webp)

## Technologies

- **Next.js 16**, **React 19** and strict **TypeScript**, in an npm workspaces monorepo.
- **PostgreSQL** and **Prisma 7**, with versioned migrations.
- **BullMQ** and **Redis** for thumbnails, PDF pages, receipts, grouped emails and webhooks. **Server-Sent Events** over Redis for real time.
- **S3-compatible** storage, with signed links lasting 10 to 15 minutes.
- **Stripe** subscriptions, in test mode.
- Custom CSS with tokens as variables. Self-hosted fonts: Instrument Sans, Instrument Serif and Geist Mono.

Decisions:

- **The approval lock lives in the database.** PostgreSQL triggers reject changes to approved versions and to the decision record, even if the application has a bug.
- **Three layers of isolation:** studio context in services, a Prisma client that injects `studio_id`, and composite keys that prevent cross-studio references.
- **SeaweedFS instead of MinIO** in development: open-source MinIO was archived and no longer gets fixes. The API is the same.
- **Real time only signals that something changed.** Each screen fetches data again with its own permission, so revoking a link takes effect immediately.
- **Link tokens** are looked up by hash and stored encrypted, so the studio can copy the link again.
- **Outgoing webhooks** only reach public addresses, checked on the connection itself, against SSRF.
- **Comments are plain text**, with a nonce-based CSP as a second barrier.

Known limits: the client's identity is whatever they type on entry (the receipt says so, and it does not replace an ICP-Brasil signature); Asaas, Pix and boleto are not implemented; the legal texts are templates.

## Result

- **84 tests**: studio isolation, database locks, plan limits, links, billing, EXIF and GPS removal, PDF conversion and WCAG AA contrast of the tokens.
- **Browser script** for the review screen at 1280 and 375 px: zoom, area, keyboard, pinch, long press, approval and comparison, with no WCAG A/AA violations in axe and no console errors.
- **Full-flow script** against real PostgreSQL, Redis, S3 and email: sign-up, upload, client link, real-time comment, email digest, second version, approval and receipt.
- **Simultaneous requests** on PostgreSQL: version and comment numbering, single approval and plan limits.
- Not tested yet: the Docker image and billing against a Stripe account.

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
npm run db:seed           # optional: demo@aprova.local / demonstracao-1
npm run worker            # in one terminal
npm run dev               # in another
```

On Windows without virtualization, `npm run infra:local` replaces `npm run infra`. First extract [Redis](https://github.com/redis-windows/redis-windows/releases), [SeaweedFS](https://github.com/seaweedfs/seaweedfs/releases) and [Mailpit](https://github.com/axllent/mailpit/releases) into `.data/bin`.

With no database at all, `npm run dev` already serves `/`, `/demonstracao` and `/referencia`.

```bash
npm test                  # no Docker: PostgreSQL embedded in the process
npm run lint && npm run typecheck
npm run build && npm start
npm run e2e:demo          # review screen, no database
npm run e2e               # full flow, with infrastructure and worker
npm run e2e:concorrencia  # simultaneous requests, with infrastructure
```

The SaaS owner's panel is at `/admin`: `npm run superadmin -- person@domain.com`.

## Structure

```
apps/web/           dashboard, client area, landing page and API
apps/worker/        queue process
packages/core/      pure rules: plans, roles, geometry, mentions
packages/db/        schema, migrations and studio-scoped client
packages/server/    services; src/worker is only loaded by the queue process
tests/              integration
scripts/e2e/        browser scripts
```

## License

[MIT](LICENSE)

---

Made by **Roberto Belchior** · [Bit & Traço](https://any.bittracos.workers.dev)
