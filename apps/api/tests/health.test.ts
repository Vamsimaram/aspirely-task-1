import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadEnv } from '../src/env.js';
import { buildServer } from '../src/server.js';
import type { BuiltServer } from '../src/server.js';

/**
 * Route tests run against a real Fastify instance via `inject()` — no socket,
 * no port, and no database required. The DB pool is created but never
 * connected to, which is exactly the scenario /readyz must handle gracefully.
 */
let server: BuiltServer;

beforeAll(async () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'fatal',
    // Port 1 is guaranteed closed, so the probe fails fast instead of hanging.
    DATABASE_URL: 'postgres://nobody:nothing@127.0.0.1:1/northwind_test',
  });
  server = await buildServer(env);
  await server.app.ready();
});

afterAll(async () => {
  await server.app.close();
  await server.pool.end().catch(() => undefined);
});

describe('GET /healthz', () => {
  it('reports the process as alive without touching the database', async () => {
    const response = await server.app.inject({ method: 'GET', url: '/healthz' });

    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('northwind-api');
    expect(body.dependencies).toEqual([]);
    expect(typeof body.uptimeSeconds).toBe('number');
    expect(() => new Date(body.checkedAt).toISOString()).not.toThrow();
  });
});

describe('GET /readyz', () => {
  it('returns 503 and names the failing dependency when the database is unreachable', async () => {
    const response = await server.app.inject({ method: 'GET', url: '/readyz' });

    expect(response.statusCode).toBe(503);

    const body = response.json();
    expect(body.status).toBe('down');
    expect(body.dependencies).toHaveLength(1);
    expect(body.dependencies[0].name).toBe('database');
    expect(body.dependencies[0].status).toBe('down');
    expect(body.dependencies[0].error).toBeTruthy();
  });
});

describe('unknown routes', () => {
  it('returns a structured 404 rather than an HTML error page', async () => {
    const response = await server.app.inject({ method: 'GET', url: '/does-not-exist' });

    expect(response.statusCode).toBe(404);

    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /api/services', () => {
  it('degrades to a helpful 503 when the database is unavailable', async () => {
    const response = await server.app.inject({ method: 'GET', url: '/api/services' });

    expect(response.statusCode).toBe(503);

    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('DATABASE_UNAVAILABLE');
  });
});
