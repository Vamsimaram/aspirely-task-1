# infra/

Everything needed to _run_ the platform, as opposed to the application code that gets run.

Nothing in here is imported by `apps/` or `packages/` — it is consumed by Docker, by the
`Makefile`, and by CI.

## Layout

| Path       | Contents                                                           |
| ---------- | ------------------------------------------------------------------ |
| `docker/`  | Dockerfiles and the nginx config used for the production web image |
| `db/init/` | SQL executed once when the database volume is first created        |
| `scripts/` | Shell helpers invoked by `Makefile` targets                        |

## docker/

| File                | Purpose                                                                    |
| ------------------- | -------------------------------------------------------------------------- |
| `api.Dockerfile`    | Multi-stage build for the `app` service (`development` and `production`)   |
| `web.Dockerfile`    | Multi-stage build for the `web` service; production stage serves via nginx |
| `dev-entrypoint.sh` | Rebuilds `@northwind/shared` at container start, before the app runs       |
| `nginx.conf`        | SPA-aware static file config for the production web image                  |

Both Dockerfiles expect the **repo root** as their build context. A pnpm workspace install needs
the root `pnpm-lock.yaml` and `pnpm-workspace.yaml`, which are not visible from inside `apps/`.
`docker-compose.yml` already sets `context: .` — keep it that way.

### Why `dev-entrypoint.sh` exists

This one is worth understanding before you change any volume mount.

The image build compiles `packages/shared` into `packages/shared/dist`. Compose then bind-mounts
`./packages` over `/workspace/packages` so shared code hot-reloads — and that mount **hides the
`dist/` the build just produced**. The host's copy wins, and on a fresh clone the host has never
run a build. The app crashes on startup with:

```
ERR_MODULE_NOT_FOUND: Cannot find module '.../@northwind/shared/dist/index.js'
```

The entrypoint rebuilds the shared package _after_ the mounts are applied, which costs a second or
two at container start and makes `make dev` work on a clone that has never been built.

The same reasoning explains the `*_shared_node_modules` and `*_config_node_modules` named volumes
in `docker-compose.yml`: the `./packages` bind mount would otherwise hide the `node_modules` the
image installed for each shared package.

### Testing the production image

`docker-compose.yml` always builds the `development` stage. That is deliberate: its bind mounts
would hide the compiled `dist/` a production image ships, so pointing Compose at the `production`
stage produces a container that crash-loops on a missing module.

The production stage is packaged with `pnpm deploy`, which resolves the whole dependency graph and
writes a self-contained `/deploy` directory — real, flat `node_modules` including the
`@northwind/shared` workspace dependency. Two approaches that look reasonable and are not:

- **Hand-copying `node_modules` between stages.** A pnpm workspace's `node_modules` is a tree of
  symlinks into the root `.pnpm` store, so copying package directories individually leaves dangling
  links.
- **`pnpm prune --prod`.** It prunes only the workspace _root_, leaving `apps/api/node_modules`
  empty. The image builds cleanly and then dies at startup with `Cannot find package 'zod'`.

To exercise the production build, build and run it directly:

```bash
# Build the production stage (context is the repo root)
docker build -f infra/docker/api.Dockerfile --target production -t northwind/app:prod .

# Run it against the compose database, joined to the same network
docker run --rm \
  --network northwind_net \
  -e NODE_ENV=production \
  -e POSTGRES_HOST=db -e POSTGRES_PORT=5432 \
  -e POSTGRES_USER=northwind -e POSTGRES_PASSWORD=northwind_dev_pw \
  -e POSTGRES_DB=northwind_dev \
  -e APP_HOST=0.0.0.0 -e APP_PORT=3000 \
  -p 3010:3000 \
  northwind/app:prod

curl http://localhost:3010/readyz
```

Start the database first with `make up` so the `northwind_net` network exists.

For the web image, the API URL must be supplied as a **build argument**, not an environment
variable — Vite inlines `VITE_*` values into the bundle at build time and the browser never reads
them at runtime:

```bash
docker build -f infra/docker/web.Dockerfile --target production \
  --build-arg VITE_API_URL=https://api.example.com \
  -t northwind/web:prod .
```

## db/init/

Postgres runs every `.sql` and `.sh` file mounted at `/docker-entrypoint-initdb.d`, in filename
order, **only when the data directory is empty**. Number your files (`001_`, `002_`) so ordering is
explicit.

Editing a file here does **not** affect an existing local database. To apply changes:

```bash
make db-reset   # destroys the volume, then re-runs every init script
```

## scripts/

| Script           | Purpose                                                          |
| ---------------- | ---------------------------------------------------------------- |
| `wait-for-db.sh` | Polls `pg_isready` so nothing races the database on a cold start |

Scripts must be POSIX-friendly bash, start with `set -euo pipefail`, and be executable
(`chmod +x`).

## Adding infrastructure

Adding a new backing service (Redis, MinIO, a message broker) means:

1. Add the service to `docker-compose.yml` on the `northwind` network, with a healthcheck.
2. Add a named volume if it holds state.
3. Document its variables in `.env.example`.
4. Add a `make` target if it needs a dedicated workflow.
5. Note it in [`STRUCTURE.md`](../STRUCTURE.md) and the README's Services table.
