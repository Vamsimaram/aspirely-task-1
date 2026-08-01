/**
 * Public surface of @northwind/shared.
 *
 * Anything exported here is consumable by both `apps/api` and `apps/web`.
 * Keep this package runtime-agnostic: no Node-only or browser-only imports,
 * because it is bundled into both environments.
 */

export * from './types.js';
export * from './health.js';
