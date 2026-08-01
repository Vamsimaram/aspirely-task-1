/**
 * Contract types shared by the API and the web client.
 *
 * These exist so a change to an API response shape becomes a *compile error*
 * in the frontend rather than a runtime surprise in someone's browser.
 */

/** Health of a single dependency the service relies on. */
export interface DependencyHealth {
  /** Machine-readable name, e.g. "database". */
  name: string;
  /** Whether the dependency answered successfully. */
  status: HealthStatus;
  /** Round-trip time of the health probe, in milliseconds. */
  latencyMs?: number;
  /** Present only when `status` is "down" — safe to surface in logs. */
  error?: string;
}

/** Overall status vocabulary used across every health endpoint. */
export type HealthStatus = 'ok' | 'degraded' | 'down';

/** Response body of `GET /healthz` and `GET /readyz`. */
export interface HealthResponse {
  status: HealthStatus;
  /** Service identifier, e.g. "northwind-api". */
  service: string;
  version: string;
  /** Seconds the process has been running. */
  uptimeSeconds: number;
  /** ISO-8601 timestamp of when the check ran. */
  checkedAt: string;
  dependencies: DependencyHealth[];
}

/** Envelope every successful JSON endpoint returns. */
export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

/** Envelope every failed JSON endpoint returns. */
export interface ApiError {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

/**
 * Narrowing helper so callers can branch on an ApiResponse without casting.
 *
 * @example
 * if (isApiSuccess(res)) { console.log(res.data); }
 */
export function isApiSuccess<T>(response: ApiResponse<T>): response is ApiSuccess<T> {
  return response.ok === true;
}
