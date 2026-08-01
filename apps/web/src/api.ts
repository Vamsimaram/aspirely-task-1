import type { HealthResponse } from '@northwind/shared';

/**
 * Base URL of the API, injected at build time by Vite from VITE_API_URL.
 * Documented in `.env.example`; falls back to the default local API port.
 */
const API_BASE_URL = import.meta.env['VITE_API_URL'] ?? 'http://localhost:3000';

/**
 * Fetch the API's readiness report.
 *
 * `/readyz` answers with 503 when a dependency is down, but the body is still
 * valid JSON — so we read it either way and let the caller render the detail.
 */
export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/readyz`);
  return (await response.json()) as HealthResponse;
}

export { API_BASE_URL };
