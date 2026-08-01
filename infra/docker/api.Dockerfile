# syntax=docker/dockerfile:1
#
# Northwind API image.
#
# Build context is the REPO ROOT (see docker-compose.yml) because a pnpm
# workspace install needs the root lockfile and workspace manifest, not just
# the app directory.
#
# Stages:
#   base        — shared runtime with pnpm enabled
#   deps        — dependency install, cached independently of source changes
#   development — hot-reload dev server (the default for `make dev`)
#   build       — compiles TypeScript to dist/
#   production  — slim runtime with prod-only dependencies

# -----------------------------------------------------------------------------
FROM node:22-alpine AS base

# tini reaps zombie processes and forwards signals, so Ctrl-C and
# `docker compose down` actually stop the Node process cleanly.
RUN apk add --no-cache tini

ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate

WORKDIR /workspace

# -----------------------------------------------------------------------------
FROM base AS deps

# Copy only manifests first. Docker caches this layer, so editing source code
# does not trigger a full reinstall — only a manifest change does.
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

# Build shared once here so the image is usable on its own. The entrypoint
# rebuilds it at container start, because the compose bind mount hides this
# output — see infra/docker/dev-entrypoint.sh for the full explanation.
RUN pnpm --filter @northwind/shared build

# Re-assert the executable bit: a clone on Windows, or a build context copied
# through a filesystem without POSIX modes, can lose it.
RUN chmod +x /workspace/infra/docker/dev-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--", "/workspace/infra/docker/dev-entrypoint.sh"]
CMD ["pnpm", "--filter", "@northwind/api", "dev"]

# -----------------------------------------------------------------------------
FROM deps AS build

COPY . .
RUN pnpm --filter @northwind/shared build \
    && pnpm --filter @northwind/api build \
    && pnpm prune --prod

# -----------------------------------------------------------------------------
FROM base AS production

ENV NODE_ENV=production

COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/package.json ./package.json
COPY --from=build /workspace/packages/shared/dist ./packages/shared/dist
COPY --from=build /workspace/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /workspace/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
COPY --from=build /workspace/apps/api/package.json ./apps/api/package.json
COPY --from=build /workspace/apps/api/node_modules ./apps/api/node_modules

# Never run application code as root.
USER node

EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/api/dist/index.js"]
