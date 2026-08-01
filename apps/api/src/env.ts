import { z } from 'zod';

/**
 * Environment schema.
 *
 * Every variable the API reads is declared here — and every one of them is
 * documented in `.env.example` at the repo root. Parsing happens once, at
 * boot, so a missing or malformed value fails immediately with a readable
 * message instead of surfacing as `undefined` deep inside a request handler.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  APP_PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  APP_HOST: z.string().min(1).default('0.0.0.0'),

  /** Comma-separated origin list, or `*` to allow any origin. */
  CORS_ORIGIN: z.string().default('*'),

  // --- Database connection parts -------------------------------------------
  // These are the single source of truth. DATABASE_URL below is DERIVED from
  // them unless it is set explicitly, so editing POSTGRES_PASSWORD in .env
  // cannot leave a stale URL pointing at the old credentials.
  POSTGRES_HOST: z.string().min(1).default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5433),
  POSTGRES_USER: z.string().min(1).default('northwind'),
  POSTGRES_PASSWORD: z.string().default('northwind_dev_pw'),
  POSTGRES_DB: z.string().min(1).default('northwind_dev'),

  /**
   * Full connection string. Optional — when unset it is composed from the
   * POSTGRES_* parts above. Set it explicitly only to point at a database
   * those parts can't describe (a managed instance with extra query flags).
   */
  DATABASE_URL: z.string().url().optional(),

  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
});

/**
 * Validated configuration. `DATABASE_URL` is non-optional here even though the
 * schema allows it to be absent, because `loadEnv` always resolves one.
 */
export type Env = Omit<z.infer<typeof envSchema>, 'DATABASE_URL'> & {
  DATABASE_URL: string;
};

/**
 * Build a Postgres connection string from its parts.
 *
 * User and password are percent-encoded: a password containing `@`, `/`, or
 * `:` would otherwise silently corrupt the URL and produce a confusing
 * authentication failure rather than an obvious parse error.
 */
export function buildDatabaseUrl(parts: {
  POSTGRES_USER: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_HOST: string;
  POSTGRES_PORT: number;
  POSTGRES_DB: string;
}): string {
  const user = encodeURIComponent(parts.POSTGRES_USER);
  const password = encodeURIComponent(parts.POSTGRES_PASSWORD);
  const database = encodeURIComponent(parts.POSTGRES_DB);

  return `postgres://${user}:${password}@${parts.POSTGRES_HOST}:${parts.POSTGRES_PORT}/${database}`;
}

/**
 * Parse and validate `process.env`.
 *
 * @throws if any declared variable is present but invalid.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(
      `Invalid environment configuration:\n${detail}\n\n` +
        'Check your .env against .env.example, or run `make setup` to recreate it.',
    );
  }

  return {
    ...parsed.data,
    DATABASE_URL: parsed.data.DATABASE_URL ?? buildDatabaseUrl(parsed.data),
  };
}

/**
 * Turn CORS_ORIGIN into the shape @fastify/cors expects:
 * `true` for wildcard, otherwise an explicit list of allowed origins.
 */
export function parseCorsOrigin(value: string): true | string[] {
  const trimmed = value.trim();
  if (trimmed === '*' || trimmed === '') return true;

  return trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
