'use strict';

const http = require('http');
const cron = require('node-cron');
const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { initSocket } = require('./services/socket');
const { runRentAutomation } = require('./services/jobs');
const googlePlaces = require('./services/googlePlaces');
const siteSettings = require('./services/siteSettings');
const { runMigrations } = require('./services/migration');
const logger = require('./utils/logger');

async function start() {
  try {
    await connectDB();
    await Promise.all([googlePlaces.syncRuntimeKey(), siteSettings.ensureDefaults()]);
    await runMigrations();
    await siteSettings.syncExpired();
    const server = http.createServer(app);
    initSocket(server, [env.clientUrl, env.renderExternalUrl, 'http://localhost:5173', 'http://127.0.0.1:5173']);

    server.listen(env.port, () => {
      logger.info(`PropertyHub API listening on ${env.serverUrl} (${env.nodeEnv})`);
      logger.info(
        `Integrations → email:${env.integrations.email ? 'on' : 'dev-log'} cloudinary:${env.integrations.cloudinary ? 'on' : 'local-disk'} razorpay:${env.integrations.razorpay ? 'test-or-live-keys' : 'unconfigured-real-payments-off'} ai:${env.integrations.ai ? 'on' : 'fallback'} maps:${env.integrations.maps ? 'on' : 'osm-fallback'}`
      );
    });

    // Daily automation at 08:00 IST. Also run shortly after boot so demo data is fresh.
    cron.schedule('0 8 * * *', () => runRentAutomation().catch((e) => logger.error('Rent cron failed', e)), { timezone: 'Asia/Kolkata' });
    setTimeout(() => runRentAutomation().catch((e) => logger.error('Startup rent job failed', e.message)), 8000);

    // Site maintenance removes itself at the configured end time, even with no visitors.
    cron.schedule('*/1 * * * *', () => siteSettings.syncExpired().catch((e) => logger.error('Maintenance auto-off failed', e.message)), { timezone: 'Asia/Kolkata' });
    setTimeout(() => siteSettings.syncExpired().catch((e) => logger.error('Startup maintenance check failed', e.message)), 3000);

    const shutdown = async (signal) => {
      logger.info(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await require('mongoose').connection.close();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000);
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (err) => logger.error('Unhandled rejection:', err));
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught exception:', err);
      process.exit(1);
    });
  } catch (err) {
    logger.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
