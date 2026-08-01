# Repository Structure

How this monorepo is organised, what belongs where, and why the boundaries sit where they do.

If you're setting up your machine for the first time, start with the
[README](README.md#getting-started) instead — this document is about _where code goes_.

---

## The whole tree

```
.
├── apps/                       # Deployable applications — things that run
│   ├── api/                    # Fastify + TypeScript HTTP API
│   │   ├── src/
│   │   │   ├── db/             # Connection pool and database health probes
│   │   │   ├── routes/         # HTTP route handlers, one file per resource
│   │   │   ├── env.ts          # Environment schema — the only place env is read
│   │   │   ├── server.ts       # Builds a wired Fastify instance (no listen)
│   │   │   └── index.ts        # Process entrypoint: listen + graceful shutdown
│   │   └── tests/              # Vitest suites for this app
│   │
│   └── web/                    # React + Vite frontend
│       ├── src/
│       └── tests/
│
├── packages/                   # Shared libraries — things that get imported
│   ├── config/                 # Shared ESLint / TypeScript / Prettier config
│   └── shared/                 # Types and helpers used by BOTH apps
│       ├── src/
│       └── tests/
│
├── infra/                      # How the platform runs, not what it does
│   ├── docker/                 # Dockerfiles, dev entrypoint, nginx config
│   ├── db/init/                # SQL run once when the DB volume is created
│   └── scripts/                # Shell helpers invoked by the Makefile
│
├── .github/workflows/          # CI pipeline definitions
│
├── docker-compose.yml          # Local dev stack: app + db (+ web via profile)
├── .env.example                # Documented template for every env variable
├── Makefile                    # One-command workflows: setup, dev, lint, test
├── README.md                   # Getting Started and day-to-day usage
├── STRUCTURE.md                # This file
├── package.json                # Workspace root — scripts and shared devDeps
├── pnpm-workspace.yaml         # Declares which globs are workspace packages
├── turbo.json                  # Task graph, caching, and dependency ordering
└── tsconfig.base.json          # Compiler options every package inherits
```

---

## Top-level directories

### `/apps` — deployable applications

Things that **run**. Each subdirectory is independently deployable, owns a `package.json`, and
produces its own build artefact or container image.

| App   | Package name     | What it is                             |
| ----- | ---------------- | -------------------------------------- |
| `api` | `@northwind/api` | Fastify HTTP API, backed by PostgreSQL |
| `web` | `@northwind/web` | React single-page app, built with Vite |

**Rules:**

- An app **may** depend on any `packages/*`.
- An app **must never** import from another app. If `api` and `web` need the same code, it belongs
  in `packages/shared`. This is the rule that keeps apps independently deployable — the moment one
  app reaches into another, you can no longer ship them separately.
- Anything app-specific (routes, components, config wiring) stays here rather than leaking into
  `packages/`.

### `/packages` — shared libraries

Things that get **imported**. Never deployed on their own; they exist to be consumed by apps or by
other packages.

| Package  | Package name        | What it provides                                     |
| -------- | ------------------- | ---------------------------------------------------- |
| `shared` | `@northwind/shared` | API contract types + helpers used by both apps       |
| `config` | `@northwind/config` | Shared ESLint flat config and TypeScript base config |

**Rules:**

- A package **must never** import from `apps/`. Dependencies point one direction only:
  `apps → packages`. A cycle here breaks the build graph and the Turborepo cache.
- `packages/shared` must stay **runtime-agnostic** — no Node-only APIs (`fs`, `process` beyond env)
  and no browser-only APIs (`window`, `document`), because it is bundled into both a Node server
  and a browser bundle.
- Packages are referenced with pnpm's `workspace:*` protocol, so they always resolve to local
  source rather than to a published version from a registry.

**Why `shared` earns its keep:** the API's response types are declared once and consumed by the
frontend. Change a response shape and the frontend fails to compile — a change becomes a build
error rather than a runtime bug in a user's browser.

### `/infra` — how the platform runs

Everything needed to **operate** the system, as opposed to the application code being operated.
Nothing here is imported by `apps/` or `packages/`; it is consumed by Docker, the `Makefile`, and
CI.

| Path       | Contents                                                              |
| ---------- | --------------------------------------------------------------------- |
| `docker/`  | `api.Dockerfile`, `web.Dockerfile`, `dev-entrypoint.sh`, `nginx.conf` |
| `db/init/` | Numbered SQL run once when the Postgres volume is first created       |
| `scripts/` | Shell helpers (e.g. `wait-for-db.sh`) invoked by `Makefile` targets   |

See [`infra/README.md`](infra/README.md) for the details, including why the Docker build context is
the repo root and how to add a new backing service.

### `/.github` — CI

Workflow definitions for GitHub Actions. The `verify` job mirrors `make check` (format, lint,
typecheck, test, build). A second `docker` job builds the images, boots the stack, and asserts the
API reaches the database — the part `make check` cannot cover without Docker.

---

## Root files

| File                  | Purpose                                                                               |
| --------------------- | ------------------------------------------------------------------------------------- |
| `docker-compose.yml`  | Local dev stack — `app` and `db` services, named volumes, shared bridge network       |
| `.env.example`        | Documented template for every environment variable; copied to `.env` by `make setup`  |
| `Makefile`            | The command surface. `setup`, `dev`, `lint`, `test` and more — run `make help`        |
| `package.json`        | Workspace root: shared devDependencies and the scripts Turborepo fans out             |
| `pnpm-workspace.yaml` | Tells pnpm that `apps/*` and `packages/*` are workspace members                       |
| `turbo.json`          | Task graph — declares that `build` must run before `test`, and what is cacheable      |
| `tsconfig.base.json`  | Compiler options every package extends, so strictness is uniform                      |
| `.prettierrc.json`    | Formatting rules, applied repo-wide                                                   |
| `.editorconfig`       | Editor-level whitespace rules, honoured by most IDEs without a plugin                 |
| `.nvmrc`              | Pinned Node major version; `nvm use` reads it                                         |
| `.dockerignore`       | Keeps the Docker build context small and prevents `.env` from being baked into images |
| `.gitignore`          | Excludes dependencies, build output, and `.env` — while keeping `.env.example`        |

---

## Why a monorepo

**One clone, one command.** A new engineer runs `make setup && make dev` and has the entire
platform running. No hunting for repos, no cross-repo version matching.

**Atomic cross-cutting changes.** Changing an API response shape and the frontend that consumes it
is one commit, one PR, one review — not two PRs that must merge in the right order.

**Shared tooling, defined once.** Lint rules, TypeScript settings, and formatting live in
`packages/config` and `tsconfig.base.json`. Update a rule in one place and every package picks it
up.

**Cached, dependency-aware task running.** Turborepo understands that `@northwind/api` depends on
`@northwind/shared`, so `make test` builds `shared` first and skips work whose inputs haven't
changed.

### The trade-offs we accepted

Monorepos aren't free. Ours are managed rather than absent:

- **Build times grow with the repo.** Mitigated by Turborepo's content-addressed cache — unchanged
  packages are never rebuilt.
- **Coupling is easy to introduce by accident.** Mitigated by the one-directional dependency rule
  (`apps → packages`, never the reverse, never app-to-app) and by keeping `shared` small.
- **CI runs more than it strictly needs to.** Acceptable at this size; when it stops being
  acceptable, Turborepo's affected-package filtering is the next step.

---

## Tooling choices

| Choice                  | Why                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **pnpm workspaces**     | Fast, disk-efficient via content-addressed store; strict by default, so a package can't import something it didn't declare |
| **Turborepo**           | Understands the dependency graph and caches task output; minimal config on top of pnpm                                     |
| **Corepack**            | Pins the exact pnpm version in `package.json` — no "works on my machine" from version drift                                |
| **TypeScript (strict)** | `strict` plus `noUncheckedIndexedAccess` across every package, set once in `tsconfig.base.json`                            |
| **Vitest**              | Same test runner for Node and browser code, so there's one thing to learn                                                  |
| **Fastify**             | Fast, schema-first, first-class TypeScript types                                                                           |
| **PostgreSQL 16**       | Matches the production target; pinned by tag so local and CI agree                                                         |

---

## Adding to the repo

### A new app

```bash
mkdir -p apps/reporting/src
```

1. Add `apps/reporting/package.json`, named `@northwind/reporting`, `"private": true`.
2. Give it the standard scripts: `build`, `dev`, `lint`, `typecheck`, `test`, `clean` — Turborepo
   discovers tasks by script name, so a missing one silently skips that app.
3. Add `tsconfig.json` extending `../../tsconfig.base.json`.
4. Add `eslint.config.js` re-exporting `@northwind/config/eslint`.
5. Depend on shared code with `"@northwind/shared": "workspace:*"`.
6. If it needs to run in Docker: add a Dockerfile in `infra/docker/`, a service in
   `docker-compose.yml`, and its variables in `.env.example`.
7. Run `make setup` so pnpm links the new workspace member.
8. Add it to the table in this file.

### A new shared package

Same as above under `packages/` — but first ask whether it's genuinely shared. Code used by exactly
one app belongs in that app. Premature extraction into `packages/` is the most common way a
monorepo becomes hard to change.

### A new environment variable

1. Document it in `.env.example` with a comment explaining its purpose and valid values.
2. Declare it in the Zod schema at [`apps/api/src/env.ts`](apps/api/src/env.ts).
3. If containers need it, wire it through `docker-compose.yml`.
4. Do all of this **in the same commit** as the code that reads it.

### A new backing service (Redis, S3, a queue)

1. Add the service to `docker-compose.yml` on the `northwind` network, with a healthcheck.
2. Add a named volume if it holds state.
3. Document its variables in `.env.example`.
4. Add a `make` target if it needs its own workflow.
5. Update the Services table in the README and the `infra/` section here.

---

## Conventions

- **Package names** are scoped `@northwind/*` and match their directory name.
- **All packages are `"private": true`.** Nothing here is published to a registry.
- **Every package implements the same script names** (`build`, `lint`, `typecheck`, `test`,
  `clean`) so `make <target>` works uniformly across the workspace. A package with genuinely
  nothing to do (like `config`) still defines the script as a no-op echo, so it never looks like a
  silent failure.
- **Tests live in `tests/`** next to `src/`, not interleaved with source.
- **Imports use `.js` extensions** in TypeScript source. This is correct, not a typo: ESM resolution
  requires the extension of the _emitted_ file.
