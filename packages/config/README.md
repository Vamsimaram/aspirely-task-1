# @northwind/config

Shared lint, format, and TypeScript configuration for every package in the monorepo.

This package ships **configuration only** — no runtime code. It exists so that lint rules and
compiler options are defined once and inherited everywhere, instead of drifting per app.

## What's in here

| File                | Import specifier                   | Purpose                                                               |
| ------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| `eslint.config.js`  | `@northwind/config/eslint`         | Base flat config: JS + TypeScript recommended rules, plus house rules |
| `eslint.browser.js` | `@northwind/config/eslint-browser` | Base config plus browser globals and JSX parsing                      |
| `tsconfig.json`     | `@northwind/config/tsconfig`       | Re-export of the root `tsconfig.base.json` so packages extend by name |

## Using it

**ESLint, Node packages** — in your package's `eslint.config.js`:

```js
import base from '@northwind/config/eslint';

export default [
  ...base,
  {
    // package-specific overrides go here
  },
];
```

**ESLint, browser packages** — use the browser variant instead:

```js
import browser from '@northwind/config/eslint-browser';

export default browser;
```

Reach for `eslint-browser` rather than importing `globals` yourself. pnpm's strict resolution
rejects packages you haven't declared, so a frontend package importing `globals` directly would
have to add it as its own dependency — duplicating a concern this package already owns.

**TypeScript** — in your package's `tsconfig.json`:

```json
{
  "extends": "@northwind/config/tsconfig",
  "compilerOptions": {
    "outDir": "dist"
  },
  "include": ["src"]
}
```

Then add the dependency in your `package.json`:

```json
{
  "devDependencies": {
    "@northwind/config": "workspace:*"
  }
}
```

## Changing a rule

Edit `eslint.config.js` here and every package picks it up on the next `make lint`. If a rule only
makes sense for one app, override it in that app's own config rather than loosening the shared one.
