# syntax=docker/dockerfile:1
#
# Northwind web frontend image.
# Build context is the REPO ROOT — see the note in api.Dockerfile.

# -----------------------------------------------------------------------------
FROM node:22-alpine AS base

RUN apk add --no-cache tini

ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate

WORKDIR /workspace

# -----------------------------------------------------------------------------
FROM base AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

# -----------------------------------------------------------------------------
FROM deps AS development

COPY . .
RUN pnpm --filter @northwind/shared build
RUN chmod +x /workspace/infra/docker/dev-entrypoint.sh

EXPOSE 5173
# The entrypoint rebuilds @northwind/shared after the bind mounts are applied —
# see infra/docker/dev-entrypoint.sh.
ENTRYPOINT ["/sbin/tini", "--", "/workspace/infra/docker/dev-entrypoint.sh"]
CMD ["pnpm", "--filter", "@northwind/web", "dev"]

# -----------------------------------------------------------------------------
FROM deps AS build

COPY . .
RUN pnpm --filter @northwind/shared build \
    && pnpm --filter @northwind/web build

# -----------------------------------------------------------------------------
# Production serves the compiled static bundle through nginx — no Node runtime
# is needed once Vite has built the assets.
FROM nginx:1.27-alpine AS production

COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
