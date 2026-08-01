import { aggregateHealth, healthStatusToHttpCode } from '@northwind/shared';
import type { DependencyHealth, HealthResponse } from '@northwind/shared';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { probeDatabase } from '../db/pool.js';

const SERVICE_NAME = 'northwind-api';
const SERVICE_VERSION = process.env['npm_package_version'] ?? '0.1.0';

interface HealthRouteOptions {
  pool: pg.Pool;
}

/**
 * Liveness and readiness endpoints.
 *
 *   GET /healthz — is the process alive? Never touches the database, so a
 *                  database outage does not cause the container to be killed.
 *   GET /readyz  — can the process serve traffic? Checks every dependency and
 *                  returns 503 when one is down, so a load balancer stops
 *                  routing to it.
 */
export async function registerHealthRoutes(
  app: FastifyInstance,
  options: HealthRouteOptions,
): Promise<void> {
  const { pool } = options;

  app.get('/healthz', async () => buildResponse([]));

  app.get('/readyz', async (_request, reply) => {
    const probe = await probeDatabase(pool);

    const database: DependencyHealth = probe.reachable
      ? { name: 'database', status: 'ok', latencyMs: round(probe.latencyMs) }
      : { name: 'database', status: 'down', latencyMs: round(probe.latencyMs), error: probe.error };

    const body = buildResponse([database]);
    return reply.code(healthStatusToHttpCode(body.status)).send(body);
  });
}

function buildResponse(dependencies: DependencyHealth[]): HealthResponse {
  return {
    status: aggregateHealth(dependencies),
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    checkedAt: new Date().toISOString(),
    dependencies,
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
