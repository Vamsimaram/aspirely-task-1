import { describe, expect, it } from 'vitest';

import { aggregateHealth, healthStatusToHttpCode } from '../src/health.js';
import { isApiSuccess } from '../src/types.js';
import type { ApiResponse, DependencyHealth } from '../src/types.js';

const dep = (name: string, status: DependencyHealth['status']): DependencyHealth => ({
  name,
  status,
});

describe('aggregateHealth', () => {
  it('reports ok when there are no dependencies to check', () => {
    expect(aggregateHealth([])).toBe('ok');
  });

  it('reports ok when every dependency is ok', () => {
    expect(aggregateHealth([dep('database', 'ok'), dep('cache', 'ok')])).toBe('ok');
  });

  it('reports degraded when at least one dependency is degraded', () => {
    expect(aggregateHealth([dep('database', 'ok'), dep('cache', 'degraded')])).toBe('degraded');
  });

  it('lets a single down dependency win over healthy ones', () => {
    expect(aggregateHealth([dep('database', 'down'), dep('cache', 'ok')])).toBe('down');
  });

  it('prefers down over degraded when both are present', () => {
    expect(aggregateHealth([dep('database', 'down'), dep('cache', 'degraded')])).toBe('down');
  });
});

describe('healthStatusToHttpCode', () => {
  it('keeps a healthy service in rotation', () => {
    expect(healthStatusToHttpCode('ok')).toBe(200);
  });

  it('keeps a degraded service in rotation rather than dropping traffic', () => {
    expect(healthStatusToHttpCode('degraded')).toBe(200);
  });

  it('pulls a down service out of rotation with 503', () => {
    expect(healthStatusToHttpCode('down')).toBe(503);
  });
});

describe('isApiSuccess', () => {
  it('narrows a successful response to its data payload', () => {
    const response: ApiResponse<{ id: number }> = { ok: true, data: { id: 7 } };
    expect(isApiSuccess(response)).toBe(true);
    if (isApiSuccess(response)) {
      expect(response.data.id).toBe(7);
    }
  });

  it('rejects an error response', () => {
    const response: ApiResponse<never> = {
      ok: false,
      error: { code: 'NOT_FOUND', message: 'missing' },
    };
    expect(isApiSuccess(response)).toBe(false);
  });
});
