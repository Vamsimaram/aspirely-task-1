import type { HealthResponse } from '@northwind/shared';
import { useEffect, useState } from 'react';

import { API_BASE_URL, fetchHealth } from './api.js';

type LoadState =
  | { phase: 'loading' }
  | { phase: 'loaded'; health: HealthResponse }
  | { phase: 'error'; message: string };

/**
 * A deliberately small dashboard. Its only job in Sprint 1 is to prove the
 * frontend can reach the API and that both apps share types from
 * @northwind/shared — i.e. that the monorepo wiring is real.
 */
export function App(): JSX.Element {
  const [state, setState] = useState<LoadState>({ phase: 'loading' });

  useEffect(() => {
    let cancelled = false;

    fetchHealth()
      .then((health) => {
        if (!cancelled) setState({ phase: 'loaded', health });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            phase: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="page">
      <header>
        <h1>Northwind Platform</h1>
        <p className="subtitle">
          Local development environment · API at <code>{API_BASE_URL}</code>
        </p>
      </header>

      <section className="card">
        <h2>API health</h2>

        {state.phase === 'loading' && <p>Checking…</p>}

        {state.phase === 'error' && (
          <div>
            <p className="status status--down">Could not reach the API</p>
            <p className="detail">{state.message}</p>
            <p className="detail">
              Is the <code>app</code> service running? Try <code>make ps</code> then{' '}
              <code>make logs</code>.
            </p>
          </div>
        )}

        {state.phase === 'loaded' && (
          <div>
            <p className={`status status--${state.health.status}`}>{state.health.status}</p>
            <dl>
              <dt>Service</dt>
              <dd>{state.health.service}</dd>
              <dt>Version</dt>
              <dd>{state.health.version}</dd>
              <dt>Uptime</dt>
              <dd>{state.health.uptimeSeconds}s</dd>
            </dl>

            <h3>Dependencies</h3>
            {state.health.dependencies.length === 0 ? (
              <p className="detail">None reported.</p>
            ) : (
              <ul>
                {state.health.dependencies.map((dependency) => (
                  <li key={dependency.name}>
                    <strong>{dependency.name}</strong> — {dependency.status}
                    {dependency.latencyMs !== undefined && ` (${dependency.latencyMs}ms)`}
                    {dependency.error && <div className="detail">{dependency.error}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
