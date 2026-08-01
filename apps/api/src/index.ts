import { loadEnv } from './env.js';
import { buildServer } from './server.js';

/**
 * Process entrypoint: parse config, start the server, and shut down cleanly.
 */
async function main(): Promise<void> {
  const env = loadEnv();
  const { app, pool } = await buildServer(env);

  // Close the HTTP listener and drain the connection pool before exiting, so
  // `docker compose down` and Ctrl-C don't leave half-finished queries behind.
  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'shutting down');
    try {
      await app.close();
      await pool.end();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'error during shutdown');
      process.exit(1);
    }
  };

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      void shutdown(signal);
    });
  }

  try {
    await app.listen({ port: env.APP_PORT, host: env.APP_HOST });
    app.log.info(`Northwind API ready at http://${env.APP_HOST}:${env.APP_PORT}`);
  } catch (error) {
    app.log.error({ err: error }, 'failed to start server');
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  // Nothing is initialised yet at this point, so plain stderr is all we have.
  console.error('Fatal startup error:', error);
  process.exit(1);
});
