# @northwind/web

The Northwind Platform frontend — React 18 built with Vite.

In Sprint 1 this is a deliberately small status dashboard. Its job is to prove the monorepo wiring
is real: it consumes types from `@northwind/shared` — the same types the API uses to build its
responses — so a contract change becomes a compile error here.

## Running it

The web service sits behind a Docker Compose profile, so the default `make dev` stays fast for
backend work. To start it:

```bash
docker compose --profile web up
```

Then open <http://localhost:5173>.

To run just the frontend on your host against an already-running API:

```bash
pnpm --filter @northwind/web dev
```

## Layout

```
src/
├── App.tsx       # Status dashboard — renders the API's /readyz report
├── api.ts        # Typed fetch wrapper around the API
├── main.tsx      # React root
└── styles.css
tests/
└── api.test.ts   # Guards the @northwind/shared workspace link
```

## Configuration

`VITE_API_URL` is the only variable this app reads. It's documented in
[`.env.example`](../../.env.example) and injected at build time by Vite.

It must be a **host-visible** address (`http://localhost:3000`), never a Docker service name like
`http://app:3000` — the browser runs outside the Docker network and cannot resolve service names.
Only variables prefixed `VITE_` are exposed to client code; that's a Vite guard against leaking
server secrets into a bundle.

## Tests

```bash
make test        # from the repo root
pnpm test        # from this directory
```

The test here is intentionally about integration, not UI: it fails if `@northwind/shared` stops
resolving or its build output goes stale, catching workspace-linking regressions in CI rather than
in someone's browser.
