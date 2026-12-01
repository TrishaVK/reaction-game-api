import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createScoresRouter } from './routes/scoresRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

/**
 * Builds and configures the Express application without binding a network port.
 * @param {{db: import('better-sqlite3').Database, rateLimitOptions?: object}} options
 */
export function createApp({ db, rateLimitOptions } = {}) {
  if (!db) {
    throw new Error('createApp requires an initialized SQLite database instance.');
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  const { apiLimiter, scoreSubmitLimiter } = createRateLimiters(rateLimitOptions);
  app.use('/api', apiLimiter);

  app.use('/api/health', createHealthRouter({ db }));
  app.use('/api/scores', createScoresRouter({ db, scoreSubmitLimiter }));
  app.use('/api', notFoundHandler);

  app.use(express.static(PUBLIC_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use(errorHandler);
  return app;
}
