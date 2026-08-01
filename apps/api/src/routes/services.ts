import type { ApiResponse } from '@northwind/shared';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

interface ServiceRouteOptions {
  pool: pg.Pool;
}

/** A row from the `services` table seeded by infra/db/init/001_init.sql. */
interface ServiceRecord {
  id: number;
  name: string;
  owner_team: string;
  repo_url: string | null;
  created_at: string;
}

/**
 * A single real, database-backed endpoint.
 *
 * Its job in Sprint 1 is to prove the whole vertical slice works end to end:
 * env parsing -> connection pool -> Postgres -> seed data -> JSON response.
 * If `GET /api/services` returns rows, the local environment is genuinely
 * wired up rather than merely booting.
 */
export async function registerServiceRoutes(
  app: FastifyInstance,
  options: ServiceRouteOptions,
): Promise<void> {
  const { pool } = options;

  app.get('/api/services', async (_request, reply) => {
    try {
      const result = await pool.query<ServiceRecord>(
        'SELECT id, name, owner_team, repo_url, created_at FROM services ORDER BY name ASC',
      );

      const body: ApiResponse<ServiceRecord[]> = { ok: true, data: result.rows };
      return reply.code(200).send(body);
    } catch (error) {
      app.log.error({ err: error }, 'failed to list services');

      const body: ApiResponse<never> = {
        ok: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message:
            'Could not read from the database. Is the `db` container running? Try `make ps`.',
        },
      };
      return reply.code(503).send(body);
    }
  });
}
