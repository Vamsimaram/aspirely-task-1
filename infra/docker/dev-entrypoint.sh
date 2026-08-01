#!/bin/sh
#
# Development container entrypoint.
#
# WHY THIS EXISTS
# ---------------
# The image build compiles packages/shared into packages/shared/dist. But
# docker-compose.yml then bind-mounts ./packages over /workspace/packages for
# hot reload, and that mount HIDES the dist/ the build just produced — the host
# copy wins, and on a fresh clone the host has never run a build.
#
# The result without this script is an immediate crash on startup:
#   ERR_MODULE_NOT_FOUND: Cannot find module '.../@northwind/shared/dist/index.js'
#
# So we rebuild the shared package here, AFTER the bind mounts are in place.
# It costs a second or two on container start and makes `make dev` work on a
# clone that has never been built.

set -e

echo "==> Building @northwind/shared (bind mounts hide the image's build output)"
pnpm --filter @northwind/shared build

echo "==> Starting application"
exec "$@"
