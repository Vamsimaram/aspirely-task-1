# @northwind/api

The Northwind Platform HTTP API — Fastify 5 on TypeScript, backed by PostgreSQL 16.

## Running it

From the **repo root** (not this directory):

```bash
make dev        # API + database, both in Docker, with hot reload
make dev-host   # API on your host, database in Docker (easier to attach a debugger)
```

Both are covered in the [root README](../../README.md#two-ways-to-run-the-app).

## Endpoints

| Method | Path            | Purpose                                                                              |
| ------ | --------------- | ------------------------------------------------------------------------------------ |
| `GET`  | `/healthz`      | Liveness. Never touches the database, so a DB outage can't get the container killed. |
| `GET`  | `/readyz`       | Readiness. Probes every dependency; returns `503` when one is down.                  |
| `GET`  | `/api/services` | Lists rows from the `services` table. Proves the full vertical slice works.          |

Unknown routes return a structured `404` JSON body, never an HTML error page.

## Layout

```
src/
├── db/
│   └── pool.ts        # Connection pool + a probe that never throws
├── routes/
│   ├── health.ts      # /healthz and /readyz
│   └── services.ts    # /api/services
├── env.ts             # Zod schema — the only place process.env is read
├── server.ts          # buildServer(): a wired Fastify instance, not listening
└── index.ts           # Entrypoint: listen, then shut down gracefully
tests/
├── env.test.ts
└── health.test.ts
```

`server.ts` is kept separate from `index.ts` on purpose: tests call `buildServer()` and drive it
with `app.inject()`, so they need no port and no database.

## Configuration

Every variable is declared in [`src/env.ts`](src/env.ts) and documented in
[`.env.example`](../../.env.example) at the repo root. Validation runs once at boot — a missing or
malformed value fails immediately with a message naming the offending variable, rather than
surfacing as `undefined` deep inside a request handler.

Adding a variable means touching both files, in the same commit as the code that reads it.

## Tests

```bash
make test         # from the repo root
pnpm test         # from this directory
pnpm test:watch   # watch mode
```

Route tests deliberately point at an unreachable database (`127.0.0.1:1`) to exercise the failure
path — `/readyz` must return a useful `503` rather than hanging or crashing.

## Conventions

- Relative imports carry a `.js` extension, because ESM resolves the _emitted_ filename.
- Logging goes through `app.log` (pino). Bare `console.log` is a lint warning.
- Handlers never throw raw database errors at clients; they map them to an `ApiError` envelope.
