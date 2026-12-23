# Uma imagem para a aplicação, a fila e as migrações; o compose escolhe o comando.
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/server/package.json packages/server/
RUN npm ci

FROM base AS app
COPY --from=deps /app ./
COPY . .
# Endereço de mentira: gerar o cliente e compilar não acessam o banco.
RUN DATABASE_URL=postgresql://x:x@localhost/x npm run db:generate && DATABASE_URL=postgresql://x:x@localhost/x npm run build
ENV NODE_ENV=production
USER node
CMD ["npm", "start"]
