import { Router } from 'express';
import { createScore, getScoreById, listScores } from '../db/scoresRepository.js';
import { NotFoundError } from '../middleware/errorHandler.js';
import {
  validateListQuery,
  validateScoreId,
  validateScorePayload
} from '../validation/scoreValidation.js';

/**
 * Creates Express router for /api/scores endpoints.
 * @param {{db: import('better-sqlite3').Database, scoreSubmitLimiter?: import('express').RequestHandler}} deps
 */
export function createScoresRouter({ db, scoreSubmitLimiter }) {
  const router = Router();
  const postMiddlewares = scoreSubmitLimiter ? [scoreSubmitLimiter] : [];

  router.post('/', ...postMiddlewares, (req, res, next) => {
    try {
      const validated = validateScorePayload(req.body);
      const created = createScore(db, validated);
      res.status(201).json({ data: created });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', (req, res, next) => {
    try {
      const queryOptions = validateListQuery(req.query);
      const scores = listScores(db, queryOptions);
      res.json({
        data: scores,
        meta: {
          count: scores.length,
          sort: queryOptions.sort,
          limit: queryOptions.limit,
          search: queryOptions.search
        }
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const id = validateScoreId(req.params.id);
      const score = getScoreById(db, id);
      if (!score) {
        throw new NotFoundError(`Score with id ${id} was not found.`);
      }
      res.json({ data: score });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
