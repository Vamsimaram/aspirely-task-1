import cors from '@fastify/cors';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { createPool } from './db/pool.js';
import { parseCorsOrigin } from './env.js';
import type { Env } from './env.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerServiceRoutes } from './routes/services.js';

export interface BuiltServer {
  app: FastifyInstance;
  pool: pg.Pool;
}

/**
 * Build a fully-wired Fastify instance without starting it.
 *
 * Kept separate from `start()` so tests can exercise routes via
 * `app.inject()` with no listening socket and no port conflicts.
 */
export async function buildServer(env: Env): Promise<BuiltServer> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // Human-readable colourised logs locally; raw JSON in production so log
      // aggregators can parse them.
      transport:
        env.NODE_ENV === 'development'
          ? {
              target: 'pino-pretty',
              options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
            }
          : undefined,
    },
    // Trust the proxy headers set by a local reverse proxy or ingress.
    trustProxy: true,
  });

  const pool = createPool(env);

  pool.on('error', (error) => {
    // An idle client erroring must not take the process down.
    app.log.error({ err: error }, 'unexpected postgres pool error');
  });

  await app.register(cors, {
    origin: parseCorsOrigin(env.CORS_ORIGIN),
    credentials: true,
  });

  await registerHealthRoutes(app, { pool });
  await registerServiceRoutes(app, { pool });

  app.setNotFoundHandler(async (request, reply) =>
    reply.code(404).send({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: `No route for ${request.method} ${request.url}`,
      },
    }),
  );

  return { app, pool };
}
