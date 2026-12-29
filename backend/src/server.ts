import http from 'node:http';
import { createApp } from './app.js';
import { closePool } from './config/database.js';
import { env } from './config/env.js';
import { getCoreBootstrapStatus } from './core/bootstrap/bootstrap.js';
import { CORE_VERSION_INFO } from './core/versioning/version.js';

async function startServer(): Promise<void> {
  const app = await createApp();
  const server = http.createServer(app);
  const bootstrap = getCoreBootstrapStatus();

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(
      `[ColorLab Printers] v${CORE_VERSION_INFO.appVersion} (${bootstrap.state}) running in ${env.NODE_ENV} mode at http://0.0.0.0:${env.PORT}`,
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[ColorLab Printers] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[ColorLab Printers] Failed to start server:', err);
  process.exit(1);
});
