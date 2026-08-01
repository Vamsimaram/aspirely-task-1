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

# Vite inlines VITE_* variables into the bundle at BUILD time — the browser
# never reads them at runtime. So the API URL has to be supplied here, not as
# a container environment variable, or the production bundle silently ships
# pointing at http://localhost:3000.
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=${VITE_API_URL}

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
