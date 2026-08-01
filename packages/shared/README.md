# @northwind/shared

Types and helpers used by **both** `apps/api` and `apps/web`.

This package is why the monorepo earns its keep: the API's response contract is declared once, and
the frontend imports the same declarations. Change a response shape and the frontend stops
compiling — a runtime bug in someone's browser becomes a build error in CI.

## What's exported

| Export                                               | Purpose                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| `HealthResponse`, `DependencyHealth`, `HealthStatus` | Shape of `/healthz` and `/readyz` responses                |
| `ApiResponse<T>`, `ApiSuccess<T>`, `ApiError`        | The success/error envelope every endpoint returns          |
| `isApiSuccess()`                                     | Type guard so callers branch on a response without casting |
| `aggregateHealth()`                                  | Rolls dependency checks up into one overall status         |
| `healthStatusToHttpCode()`                           | Maps a status to the HTTP code a probe should receive      |

## The one hard rule

**This package must stay runtime-agnostic.** It is bundled into a Node server _and_ a browser
bundle, so it must not import:

- Node-only APIs — `fs`, `path`, `child_process`
- Browser-only APIs — `window`, `document`, `localStorage`

If something needs either, it belongs in the app that has that runtime, not here.

## Using it

```json
{
  "dependencies": {
    "@northwind/shared": "workspace:*"
  }
}
```

```ts
import { aggregateHealth, isApiSuccess } from '@northwind/shared';
import type { HealthResponse } from '@northwind/shared';
```

## Building

Consumers import the compiled output in `dist/`, so this package must be built before anything that
depends on it. Turborepo handles the ordering via `dependsOn: ["^build"]` — you don't need to
sequence it by hand.

```bash
pnpm --filter @northwind/shared build
pnpm --filter @northwind/shared dev    # watch mode
```

## Adding to it

Keep it small. Something used by exactly one app belongs in that app — premature extraction into
shared code is how a monorepo becomes hard to change. Export new symbols from `src/index.ts`, and
add tests in `tests/`.
