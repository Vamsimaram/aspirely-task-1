import { describe, expect, it } from 'vitest';

import { aggregateHealth } from '@northwind/shared';
import type { HealthResponse } from '@northwind/shared';

/**
 * The web app consumes types and helpers from @northwind/shared. This test
 * exists to catch workspace-linking regressions: if the shared package stops
 * resolving or its build output goes stale, this fails at CI time rather than
 * in someone's browser.
 */
describe('shared package integration', () => {
  it('resolves @northwind/shared from the web app', () => {
    expect(typeof aggregateHealth).toBe('function');
  });

  it('agrees with the API on how a health payload rolls up', () => {
    const payload: HealthResponse = {
      status: 'down',
      service: 'northwind-api',
      version: '0.1.0',
      uptimeSeconds: 12,
      checkedAt: new Date(0).toISOString(),
      dependencies: [{ name: 'database', status: 'down', error: 'connection refused' }],
    };

    expect(aggregateHealth(payload.dependencies)).toBe(payload.status);
  });
});
