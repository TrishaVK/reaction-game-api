import { Router } from 'express';
import { checkDatabaseHealth } from '../db/scoresRepository.js';

/**
 * Creates Express router for /api/health endpoint.
 * @param {{db: import('better-sqlite3').Database}} deps
 */
export function createHealthRouter({ db }) {
  const router = Router();

  router.get('/', (_req, res) => {
    try {
      const healthy = checkDatabaseHealth(db);
      if (!healthy) {
        return res.status(503).json({
          status: 'error',
          database: 'unavailable',
          timestamp: new Date().toISOString()
        });
      }

      return res.status(200).json({
        status: 'ok',
        database: 'connected',
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString()
      });
    } catch {
      return res.status(503).json({
        status: 'error',
        database: 'error',
        timestamp: new Date().toISOString()
      });
    }
  });

  return router;
}
