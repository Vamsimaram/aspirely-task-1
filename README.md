# Northwind Software Engineer Platform

The internal tooling backbone every Northwind engineering team depends on to ship faster.

This repository is a monorepo: the API, the web frontend, shared libraries, and all
infrastructure definitions live together in one place, so a single `git clone` gives you the whole
system and one command boots it.

**New here? Go straight to [Getting Started](#getting-started).** It assumes no prior knowledge of
this repo and takes about ten minutes end to end.

---

## Contents

- [Getting Started](#getting-started)
  - [Prerequisites](#1-prerequisites)
  - [First-time setup](#2-first-time-setup)
  - [Running the app locally](#3-running-the-app-locally)
  - [Verifying it works](#4-verifying-it-works)
- [Everyday commands](#everyday-commands)
- [What's running](#whats-running)
- [Two ways to run the app](#two-ways-to-run-the-app)
- [Environment variables](#environment-variables)
- [Working with the database](#working-with-the-database)
- [Testing and linting](#testing-and-linting)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

---

## Getting Started

### 1. Prerequisites

Install these four things before you start. Each row includes the command to check whether you
already have it — run them all first; you may need to install nothing at all.

| Tool               | Minimum version | Check with         | How to install                                                                                                 |
| ------------------ | --------------- | ------------------ | -------------------------------------------------------------------------------------------------------------- |
| **Git**            | 2.30+           | `git --version`    | macOS: `xcode-select --install` · Linux: `sudo apt install git` · [git-scm.com](https://git-scm.com/downloads) |
| **Node.js**        | 20 or newer     | `node --version`   | [nodejs.org](https://nodejs.org) (choose LTS), or `nvm install` from this directory                            |
| **Docker Desktop** | 4.25+           | `docker --version` | [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/)                          |
| **Make**           | 3.81+           | `make --version`   | Preinstalled on macOS and most Linux · Windows: use WSL2 (see note below)                                      |

Some notes so none of this is guesswork:

- **You do not need to install pnpm.** This repo pins an exact pnpm version via
  [Corepack](https://nodejs.org/api/corepack.html), which ships with Node 20+. `make setup` sets it
  up for you. If Corepack can't install pnpm globally — common when Node lives in a root-owned
  directory and you have no `sudo` — `make setup` writes a small shim to `.bin/pnpm` instead and
  uses that. It's gitignored, self-healing, and needs nothing from you.
- **Docker Desktop must actually be running**, not just installed. Launch it and wait for the whale
  icon in your menu bar / system tray to stop animating. `docker info` succeeding is the real test.
- **Node version manager (optional but recommended).** This repo contains a `.nvmrc`. If you use
  [nvm](https://github.com/nvm-sh/nvm), running `nvm use` in this directory switches you to the
  right Node version automatically.
- **Windows users:** run everything inside
  [WSL2](https://learn.microsoft.com/en-us/windows/wsl/install), and clone the repo into the Linux
  filesystem (`~/code/...`), not `/mnt/c/...`. Bind-mount performance on `/mnt/c` is poor enough to
  make hot reload unusable.

Not sure whether your machine is ready? Clone the repo and run:

```bash
make doctor
```

It prints every tool it needs, the version it found, and what to do about anything missing.

### 2. First-time setup

Run these three commands. That's the whole setup.

```bash
# 1. Clone the repository and enter it
git clone https://github.com/Vamsimaram/aspirely-task-1.git
cd aspirely-task-1

# 2. Install dependencies and create your local config
make setup

# 3. Start everything
make dev
```

**What `make setup` actually does** — no magic, five steps:

1. Verifies Node 20+ is installed, and stops with a clear message if not.
2. Enables pnpm through Corepack (falling back gracefully if it can't write to `/usr/local/bin`).
3. Copies `.env.example` to `.env`. **If you already have a `.env`, it is left untouched** — your
   local edits are never overwritten.
4. Runs `pnpm install`, which installs dependencies for every package in the workspace at once.
5. Builds `@northwind/shared`. Both apps import it from its compiled output, so this is what makes
   the workspace runnable — and your editor's type hints work — immediately afterwards.

**Do you need to edit `.env`?** No. Every default in `.env.example` is chosen to work on a fresh
machine. Open it only if a port collides with something you already run — every variable is
documented inline with what it does and when to change it.

### 3. Running the app locally

```bash
make dev
```

This builds the Docker images (first run takes 2–4 minutes; later runs are cached and take
seconds) and starts two containers:

- **`app`** — the Northwind API on <http://localhost:3000>
- **`db`** — PostgreSQL 16 on `localhost:5433`

Logs from both stream into your terminal. **Press `Ctrl-C` to stop.** Source code is bind-mounted,
so editing a file under `apps/api/src` restarts the server automatically — no rebuild needed.

To run it in the background instead, use `make up`, then `make logs` to follow output and
`make down` to stop.

To also start the React frontend on <http://localhost:5173>:

```bash
docker compose --profile web up
```

The frontend is behind a Compose profile so the default `make dev` stays fast for backend work.

### 4. Verifying it works

Three checks confirm the whole stack is genuinely wired up, not just booted. Run them in a second
terminal while `make dev` is running.

**Check 1 — the API is alive:**

```bash
curl http://localhost:3000/healthz
```

Expected: `"status":"ok"` in the response.

**Check 2 — the API can reach the database:**

```bash
curl http://localhost:3000/readyz
```

Expected: `"status":"ok"` and a `dependencies` array containing `{"name":"database","status":"ok"}`.
If this returns `503` with `"status":"down"`, the API is running but cannot talk to Postgres — see
[Troubleshooting](#troubleshooting).

**Check 3 — seed data loaded:**

```bash
curl http://localhost:3000/api/services
```

Expected: a JSON list of five seeded services (`northwind-api`, `identity-service`, and so on).
This proves the migration/seed path ran and the connection pool works.

If all three pass, your environment is correct. You're ready to work.

---

## Everyday commands

Run `make help` at any time for this list with descriptions.

| Command          | What it does                                           |
| ---------------- | ------------------------------------------------------ |
| `make setup`     | First-time setup: `.env`, pnpm, dependencies           |
| `make dev`       | Start the full stack with hot reload (Ctrl-C to stop)  |
| `make lint`      | Lint every package                                     |
| `make test`      | Run the full test suite                                |
| `make up`        | Start the stack in the background                      |
| `make down`      | Stop the stack (database data is preserved)            |
| `make logs`      | Tail logs from every service                           |
| `make ps`        | Show the status of each service                        |
| `make shell`     | Open a shell inside the `app` container                |
| `make db-shell`  | Open a `psql` session against the dev database         |
| `make db-reset`  | **Destructive** — wipe the database volume and re-seed |
| `make typecheck` | Type-check every package                               |
| `make build`     | Production build of every package                      |
| `make format`    | Auto-format all source files                           |
| `make check`     | Everything CI runs: format, lint, typecheck, test      |
| `make clean`     | Remove `node_modules`, build output, and caches        |
| `make doctor`    | Diagnose a broken environment                          |

Before opening a pull request, run `make check`. It runs CI's non-Docker half — format, lint,
typecheck, test, build. CI additionally builds the Docker images and boots the stack end to end;
run `make up` if you've touched anything under `infra/` or `docker-compose.yml`.

---

## What's running

| Service | Image                | Host address            | Purpose                                     |
| ------- | -------------------- | ----------------------- | ------------------------------------------- |
| `app`   | built locally        | <http://localhost:3000> | Fastify API (`apps/api`)                    |
| `db`    | `postgres:16-alpine` | `localhost:5433`        | PostgreSQL 16, persisted in a volume        |
| `web`   | built locally        | <http://localhost:5173> | React frontend (`apps/web`) — profile `web` |

All three sit on a shared bridge network named `northwind_net`, so inside Docker they reach each
other by service name: the API connects to Postgres at `db:5432`, not `localhost`.

**Ports differ inside and outside Docker.** Postgres listens on `5432` inside the network but is
published to your host on `5433`, deliberately, so it doesn't collide with a Postgres you may
already have installed natively.

### API endpoints

| Method | Path            | Purpose                                                             |
| ------ | --------------- | ------------------------------------------------------------------- |
| `GET`  | `/healthz`      | Liveness — is the process up? Never touches the database.           |
| `GET`  | `/readyz`       | Readiness — checks dependencies; returns `503` when one is down.    |
| `GET`  | `/api/services` | Lists services from the database. Proves the full stack is working. |

---

## Two ways to run the app

**Everything in Docker** (`make dev`) — the default, and what you should use unless you have a
reason not to. It is identical for everyone on the team, which is the entire point of this setup.

**API on your host, database in Docker** (`make dev-host`) — useful when you want to attach a
native debugger, or when container file-watching is slow on your machine. It starts only the `db`
container, builds the shared package, waits for Postgres to be ready, then exports your `.env` and
runs the API with `tsx watch`.

**One `.env` serves both modes, by construction.** The API builds its connection string from the
`POSTGRES_*` parts rather than reading a hardcoded URL, so:

- On your host, `POSTGRES_HOST=localhost` and `POSTGRES_PORT=5433` point at the published port.
- In Docker, `docker-compose.yml` overrides just those two to `db` and `5432`.

Everything else — credentials, database name — comes from the same `.env` in both cases. Change
`POSTGRES_PASSWORD` once and both modes pick it up, with no second value to keep in sync.

---

## Environment variables

All configuration comes from a single `.env` file at the repo root, created by `make setup`.

- **`.env.example` is the source of truth.** Every variable the code reads is documented there with
  an inline comment explaining its purpose, its valid values, and when you'd change it.
- **`.env` is gitignored.** Never commit it, and never put a production secret in it.
- **Adding a new variable?** Add it to `.env.example` with a comment _in the same commit_ as the
  code that reads it, and declare it in the schema at [`apps/api/src/env.ts`](apps/api/src/env.ts).
  Anything undeclared fails validation at boot with a readable error rather than showing up as
  `undefined` in the middle of a request.

The committed database password is a throwaway local credential, committed on purpose so a fresh
clone boots with zero setup. Real environments inject generated secrets instead.

---

## Working with the database

Open a `psql` session:

```bash
make db-shell
```

Connect a GUI client (TablePlus, DataGrip, pgAdmin) with the defaults from `.env`:

| Field    | Value              |
| -------- | ------------------ |
| Host     | `localhost`        |
| Port     | `5433`             |
| Database | `northwind_dev`    |
| User     | `northwind`        |
| Password | `northwind_dev_pw` |

**Schema and seed data** live in [`infra/db/init/`](infra/db/init/). Postgres runs those files
**once**, when the data volume is first created. Editing them does _not_ change an existing local
database — to apply changes, run:

```bash
make db-reset    # destroys all local data, then re-runs every init script
```

Your data survives `make down` and machine restarts; only `make db-reset` (or
`docker compose down -v`) removes it.

---

## Testing and linting

```bash
make test        # run every test suite once
make lint        # lint every package
make lint-fix    # lint and auto-fix what can be fixed
make typecheck   # type-check without emitting output
make check       # all of the above, plus a format check — what CI runs
```

Tests use [Vitest](https://vitest.dev/). API route tests run against a real Fastify instance via
`app.inject()`, so they need no listening port and **no running database** — they deliberately
exercise the failure path where Postgres is unreachable.

To watch a single package while you work:

```bash
make test-watch
```

---

## Project layout

```
.
├── apps/         # Deployable applications (api, web)
├── packages/     # Shared libraries consumed by apps (shared, config)
├── infra/        # Dockerfiles, database init scripts, shell helpers
├── docker-compose.yml
├── .env.example
├── Makefile
└── STRUCTURE.md
```

[`STRUCTURE.md`](STRUCTURE.md) explains what belongs in each directory, why the boundaries are
drawn where they are, and how to add a new app or package.

---

## Troubleshooting

**`make setup` fails with "node is not installed" or a version error**
Install Node 20 or newer from [nodejs.org](https://nodejs.org). If you use nvm, run `nvm install`
from this directory to pick up `.nvmrc`.

**`corepack enable` prints `EACCES: permission denied`**
Harmless. Corepack couldn't create a global symlink because your Node install is root-owned. The
`Makefile` detects this and writes a shim to `.bin/pnpm` instead. Nothing is broken and no action
is needed.

**`pnpm: command not found`, or Turborepo says "Unable to find package manager binary"**
The `.bin/pnpm` shim is missing. Any make target recreates it — run `make setup`. To force a clean
regeneration: `rm -rf .bin && make setup`.

**`make dev` fails with "Cannot connect to the Docker daemon"**
Docker Desktop isn't running. Launch it, wait for the status indicator to settle, confirm with
`docker info`, then retry.

**Port 3000 (or 5433, or 5173) is already in use**
Find the culprit with `lsof -i :3000` (macOS/Linux), then either stop it or change the matching
variable in your `.env` and run `make restart`:

| Conflicting port | Change          | Also update                                     |
| ---------------- | --------------- | ----------------------------------------------- |
| 3000 (API)       | `APP_PORT`      | `VITE_API_URL`, so the frontend still finds it  |
| 5173 (frontend)  | `WEB_PORT`      | `CORS_ORIGIN`, or the API will reject its calls |
| 5433 (Postgres)  | `POSTGRES_PORT` | nothing — the API derives its connection string |

These variables set the **host** side only. Inside Docker the services always listen on 3000,
5173, and 5432, and `docker-compose.yml` pins those separately — so changing a host port never
leaves a container unreachable.

**`/readyz` returns 503 with `"status":"down"`**
The API is up but can't reach Postgres. Check the DB container is healthy with `make ps` — it
should say `healthy`, not `starting` or `unhealthy`. Inspect the cause with
`docker compose logs db`. On a very first boot, give it ~15 seconds; the seed scripts run before
Postgres accepts connections.

**`/api/services` returns `DATABASE_UNAVAILABLE` but `/readyz` is ok**
The connection works but the `services` table is missing — usually because the volume was created
before the init scripts existed. Fix with `make db-reset`.

**Changes to `infra/db/init/*.sql` aren't taking effect**
Expected: those scripts run only against an empty data directory. Run `make db-reset`.

**Hot reload isn't picking up my edits**
Confirm you're editing files under `apps/`, not inside a container. On Windows, this is almost
always because the repo is on `/mnt/c/...` — move the clone into the WSL2 filesystem.

**Dependency errors after pulling `main`**
Someone changed a dependency. Run `make setup` to reinstall. If it persists, `make clean && make setup`
for a from-scratch reinstall.

**Everything is broken and I want a clean slate**

```bash
make down
make clean
make db-reset   # only if you also want to wipe the database
make setup
make dev
```

Still stuck? Run `make doctor`, and include its output when you ask the team for help.

---

## Contributing

1. Branch off `main`: `git checkout -b your-name/short-description`
2. Make your change, adding tests alongside it.
3. Run `make check` — CI's non-Docker half. If you touched `infra/` or `docker-compose.yml`, also
   run `make up` to exercise the container path CI checks separately.
4. Commit and open a pull request.

Two rules worth stating explicitly:

- **New environment variable?** It must land in `.env.example` with an explanatory comment, and in
  the schema at `apps/api/src/env.ts`, in the same commit as the code that reads it.
- **New top-level directory?** It must be documented in [`STRUCTURE.md`](STRUCTURE.md) in the same
  commit.

The point of this repo is that a new engineer can clone it and be productive on day one. If
anything in this README turned out to be wrong, unclear, or incomplete while you were following
it, fixing that is a valuable contribution — please open a PR.
