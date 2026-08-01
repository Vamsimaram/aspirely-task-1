import type { DependencyHealth, HealthStatus } from './types.js';

/**
 * Roll a set of dependency checks up into one overall status.
 *
 * Rules:
 *   - no dependencies            -> "ok"      (nothing can be broken)
 *   - every dependency "ok"      -> "ok"
 *   - at least one "down"        -> "down"    (worst case wins)
 *   - otherwise (any "degraded") -> "degraded"
 *
 * Lives in the shared package so the API and any future status dashboard
 * compute the same answer from the same inputs.
 */
export function aggregateHealth(dependencies: DependencyHealth[]): HealthStatus {
  if (dependencies.length === 0) return 'ok';
  if (dependencies.some((dependency) => dependency.status === 'down')) return 'down';
  if (dependencies.some((dependency) => dependency.status === 'degraded')) return 'degraded';
  return 'ok';
}

/**
 * Map an overall health status to the HTTP status code a probe should receive.
 *
 * Kubernetes and most load balancers treat any 2xx as healthy and 503 as
 * "take me out of rotation", so "degraded" deliberately stays 200.
 */
export function healthStatusToHttpCode(status: HealthStatus): 200 | 503 {
  return status === 'down' ? 503 : 200;
}
