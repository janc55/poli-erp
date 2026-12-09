# syntax=docker/dockerfile:1

# ─────────────────────────────────────────────────────────────
# Poli-ERP API — build desde la raíz del monorepo
#   docker build -f apps/api/Dockerfile .
# ─────────────────────────────────────────────────────────────

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat wget
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY packages/database packages/database
COPY packages/shared packages/shared
COPY apps/api apps/api

# Orden estricto: Prisma generate antes de compilar TypeScript.
RUN pnpm --filter @poli-erp/database exec prisma generate --schema=prisma/schema.prisma \
  && pnpm --filter @poli-erp/database build \
  && pnpm --filter @poli-erp/shared build \
  && pnpm --filter @poli-erp/api build

FROM base AS runner
ENV NODE_ENV=production
ENV API_PORT=3001
ENV STORAGE_DRIVER=local
ENV STORAGE_LOCAL_PATH=/app/uploads

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=builder /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /app/.npmrc ./.npmrc
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/database ./packages/database
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY apps/api/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh \
  && mkdir -p /app/uploads \
  && chown -R node:node /app/uploads

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${API_PORT:-3001}/api/health" || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
