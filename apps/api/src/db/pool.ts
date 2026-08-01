import pg from 'pg';

import type { Env } from '../env.js';

const { Pool } = pg;

/**
 * Build the shared Postgres connection pool.
 *
 * One pool per process — creating a pool per request exhausts the server's
 * connection slots almost immediately under any real load.
 */
export function createPool(env: Env): pg.Pool {
  return new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    // Close idle clients so a laptop that sleeps doesn't hold dead sockets.
    idleTimeoutMillis: 30_000,
    // Fail fast when the DB is unreachable rather than hanging the request.
    connectionTimeoutMillis: 5_000,
  });
}

/** Result of a single database health probe. */
export interface DbProbeResult {
  reachable: boolean;
  latencyMs: number;
  error?: string;
}

/**
 * Probe the database with the cheapest possible round trip.
 *
 * Never throws — a health endpoint must always be able to answer, even when
 * the thing it is reporting on is broken.
 */
export async function probeDatabase(pool: pg.Pool): Promise<DbProbeResult> {
  const startedAt = process.hrtime.bigint();

  try {
    await pool.query('SELECT 1');
    return {
      reachable: true,
      latencyMs: elapsedMs(startedAt),
    };
  } catch (error) {
    return {
      reachable: false,
      latencyMs: elapsedMs(startedAt),
      error: describeError(error),
    };
  }
}

/**
 * Produce a human-readable message for any thrown value.
 *
 * Exported for testing. This is deliberately more careful than
 * `error.message`, because the most common local failure — nothing listening
 * on the database port — surfaces as an `AggregateError` from Node's
 * happy-eyeballs connect logic, and *its* own `message` is an empty string.
 * Reporting `""` in a health payload is worse than useless: the field exists
 * precisely to tell you what went wrong.
 */
export function describeError(error: unknown): string {
  if (error instanceof AggregateError) {
    const inner = error.errors
      .map((cause) => describeError(cause))
      .filter((message) => message.length > 0);

    if (inner.length > 0) {
      // Node retries IPv6 then IPv4, so the same cause often appears twice.
      return [...new Set(inner)].join('; ');
    }
  }

  if (error instanceof Error) {
    if (error.message) return error.message;

    // Errors from libpq/Node sockets often carry a code but no message.
    const code = (error as NodeJS.ErrnoException).code;
    if (code) return `${error.name}: ${code}`;

    return error.name || 'Unknown error';
  }

  const text = String(error);
  return text === '[object Object]' ? 'Unknown error' : text;
}

function elapsedMs(startedAt: bigint): number {
  return Number(process.hrtime.bigint() - startedAt) / 1_000_000;
}
