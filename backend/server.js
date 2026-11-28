
import dns from 'node:dns';

import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env, validateProductionEnv } from './config/env.js';
import { ensureDefaultSeedData } from './utils/seedData.js';

// Optional DNS override only outside production (or when explicitly enabled) so Cloud Run native DNS is untouched
if (env.nodeEnv !== 'production' || process.env.FORCE_PUBLIC_DNS === 'true') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

async function bootstrap() {
  validateProductionEnv();

  const dbConnected = await connectDatabase();

  if (!dbConnected && env.nodeEnv === 'production') {
    throw new Error(
      'Production startup aborted: MongoDB connection failed.'
    );
  }

  if (dbConnected) {
    await ensureDefaultSeedData();
  }

  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(
      `[Server] BreatheWise AI backend listening on port ${env.port} (${env.nodeEnv})`
    );
  });

  const gracefulShutdown = async (signal) => {
    console.log(`[Server] Received ${signal}, shutting down...`);

    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Fatal] Failed to start server:', err.message);
  process.exit(1);
});
