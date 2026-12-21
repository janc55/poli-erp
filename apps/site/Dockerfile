# syntax=docker/dockerfile:1

# ──────────────────────────────────────────────────────────────
# Policonsultorio UNIOR — sitio público (Next.js)
#   docker build \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.nettidev.com \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://policonsultorio.unior.edu.bo \
#     --build-arg NEXT_PUBLIC_ERP_URL=https://erp.nettidev.com \
#     -f apps/site/Dockerfile .
# ──────────────────────────────────────────────────────────────

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat wget
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS builder
ARG NEXT_PUBLIC_API_URL=https://api.nettidev.com
ARG NEXT_PUBLIC_SITE_URL=https://policonsultorio.unior.edu.bo
ARG NEXT_PUBLIC_ERP_URL=https://erp.nettidev.com
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_ERP_URL=$NEXT_PUBLIC_ERP_URL
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/site/package.json apps/site/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY apps/site apps/site

RUN pnpm --filter @poli-erp/site build

FROM base AS runner
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3002
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/apps/site/.next/standalone ./
COPY --from=builder /app/apps/site/.next/static ./apps/site/.next/static
COPY --from=builder /app/apps/site/public ./apps/site/public

RUN chown -R node:node /app
USER node
EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3002}/" || exit 1

CMD ["node", "apps/site/server.js"]
