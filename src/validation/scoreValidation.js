import { ValidationError } from '../middleware/errorHandler.js';

export const SCORE_LIMITS = Object.freeze({
  MIN_PLAYER_NAME_LENGTH: 2,
  MAX_PLAYER_NAME_LENGTH: 24,
  REQUIRED_ROUNDS: 5,
  MIN_REACTION_MS: 100,
  MAX_REACTION_MS: 5000,
  DEFAULT_LIST_LIMIT: 10,
  MAX_LIST_LIMIT: 50,
  MAX_SEARCH_LENGTH: 40
});

export const SORT_OPTIONS = Object.freeze({
  avg_asc: 'avg_reaction_ms ASC, best_reaction_ms ASC, id ASC',
  avg_desc: 'avg_reaction_ms DESC, best_reaction_ms DESC, id ASC',
  best_asc: 'best_reaction_ms ASC, avg_reaction_ms ASC, id ASC',
  newest: 'created_at DESC, id DESC'
});

const PLAYER_NAME_REGEX = /^[a-zA-Z0-9 _-]+$/;
const POSITIVE_INT_REGEX = /^\d+$/;

function isValidReactionValue(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates and normalizes a POST /api/scores request body.
 * @param {unknown} payload
 */
export function validateScorePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const errors = [];
  const rawName = payload.playerName;
  let playerName = '';

  if (typeof rawName !== 'string') {
    errors.push({ field: 'playerName', message: 'Player name must be a string.' });
  } else {
    playerName = rawName.trim().replace(/\s+/g, ' ');
    if (
      playerName.length < SCORE_LIMITS.MIN_PLAYER_NAME_LENGTH ||
      playerName.length > SCORE_LIMITS.MAX_PLAYER_NAME_LENGTH
    ) {
      errors.push({
        field: 'playerName',
        message: `Player name must be between ${SCORE_LIMITS.MIN_PLAYER_NAME_LENGTH} and ${SCORE_LIMITS.MAX_PLAYER_NAME_LENGTH} characters.`
      });
    } else if (!PLAYER_NAME_REGEX.test(playerName)) {
      errors.push({
        field: 'playerName',
        message: 'Player name may only contain letters, numbers, spaces, hyphens, and underscores.'
      });
    }
  }

  let avgReactionMs = null;
  let bestReactionMs = null;
  let roundTimes = null;
  const roundsCount = SCORE_LIMITS.REQUIRED_ROUNDS;

  if (payload.roundTimes !== undefined) {
    if (!Array.isArray(payload.roundTimes)) {
      errors.push({ field: 'roundTimes', message: 'roundTimes must be an array of reaction times.' });
    } else if (payload.roundTimes.length !== SCORE_LIMITS.REQUIRED_ROUNDS) {
      errors.push({
        field: 'roundTimes',
        message: `roundTimes must contain exactly ${SCORE_LIMITS.REQUIRED_ROUNDS} rounds.`
      });
    } else {
      const normalizedRounds = [];
      let allRoundsValid = true;

      payload.roundTimes.forEach((entry, index) => {
        if (!isValidReactionValue(entry)) {
          allRoundsValid = false;
          errors.push({
            field: `roundTimes[${index}]`,
            message: 'Each round reaction time must be a finite number in milliseconds.'
          });
          return;
        }
        const rounded = Math.round(entry);
        if (rounded < SCORE_LIMITS.MIN_REACTION_MS || rounded > SCORE_LIMITS.MAX_REACTION_MS) {
          allRoundsValid = false;
          errors.push({
            field: `roundTimes[${index}]`,
            message: `Reaction time must be between ${SCORE_LIMITS.MIN_REACTION_MS}ms and ${SCORE_LIMITS.MAX_REACTION_MS}ms.`
          });
          return;
        }
        normalizedRounds.push(rounded);
      });

      if (allRoundsValid) {
        roundTimes = normalizedRounds;
        const sum = normalizedRounds.reduce((acc, value) => acc + value, 0);
        avgReactionMs = Math.round(sum / SCORE_LIMITS.REQUIRED_ROUNDS);
        bestReactionMs = Math.min(...normalizedRounds);

        if (payload.avgReactionMs !== undefined) {
          if (
            !isValidReactionValue(payload.avgReactionMs) ||
            Math.abs(Math.round(payload.avgReactionMs) - avgReactionMs) > 1
          ) {
            errors.push({
              field: 'avgReactionMs',
              message: 'avgReactionMs does not match the submitted roundTimes.'
            });
          }
        }

        if (payload.bestReactionMs !== undefined) {
          if (
            !isValidReactionValue(payload.bestReactionMs) ||
            Math.abs(Math.round(payload.bestReactionMs) - bestReactionMs) > 1
          ) {
            errors.push({
              field: 'bestReactionMs',
              message: 'bestReactionMs does not match the submitted roundTimes.'
            });
          }
        }
      }
    }
  } else {
    if (!isValidReactionValue(payload.avgReactionMs)) {
      errors.push({
        field: 'avgReactionMs',
        message: 'avgReactionMs is required and must be a finite number in milliseconds.'
      });
    } else {
      const roundedAvg = Math.round(payload.avgReactionMs);
      if (roundedAvg < SCORE_LIMITS.MIN_REACTION_MS || roundedAvg > SCORE_LIMITS.MAX_REACTION_MS) {
        errors.push({
          field: 'avgReactionMs',
          message: `avgReactionMs must be between ${SCORE_LIMITS.MIN_REACTION_MS}ms and ${SCORE_LIMITS.MAX_REACTION_MS}ms.`
        });
      } else {
        avgReactionMs = roundedAvg;
      }
    }

    if (!isValidReactionValue(payload.bestReactionMs)) {
      errors.push({
        field: 'bestReactionMs',
        message: 'bestReactionMs is required and must be a finite number in milliseconds.'
      });
    } else {
      const roundedBest = Math.round(payload.bestReactionMs);
      if (roundedBest < SCORE_LIMITS.MIN_REACTION_MS || roundedBest > SCORE_LIMITS.MAX_REACTION_MS) {
        errors.push({
          field: 'bestReactionMs',
          message: `bestReactionMs must be between ${SCORE_LIMITS.MIN_REACTION_MS}ms and ${SCORE_LIMITS.MAX_REACTION_MS}ms.`
        });
      } else {
        bestReactionMs = roundedBest;
      }
    }

    if (avgReactionMs !== null && bestReactionMs !== null && bestReactionMs > avgReactionMs) {
      errors.push({
        field: 'bestReactionMs',
        message: 'bestReactionMs cannot be greater than avgReactionMs.'
      });
    }
  }

  if (payload.roundsCount !== undefined && payload.roundsCount !== SCORE_LIMITS.REQUIRED_ROUNDS) {
    errors.push({
      field: 'roundsCount',
      message: `roundsCount must be ${SCORE_LIMITS.REQUIRED_ROUNDS}.`
    });
  }

  if (errors.length > 0) {
    throw new ValidationError('Score validation failed.', errors);
  }

  return {
    playerName,
    avgReactionMs,
    bestReactionMs,
    roundsCount,
    roundTimes
  };
}

/**
 * Validates GET /api/scores query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateListQuery(query = {}) {
  const errors = [];

  let search = '';
  const rawSearch = query.search ?? query.q;
  if (rawSearch !== undefined) {
    if (typeof rawSearch !== 'string') {
      errors.push({ field: 'search', message: 'search query must be a string.' });
    } else {
      search = rawSearch.trim();
      if (search.length > SCORE_LIMITS.MAX_SEARCH_LENGTH) {
        errors.push({
          field: 'search',
          message: `search query cannot exceed ${SCORE_LIMITS.MAX_SEARCH_LENGTH} characters.`
        });
      }
    }
  }

  let sort = 'avg_asc';
  if (query.sort !== undefined && query.sort !== '') {
    if (typeof query.sort !== 'string' || !Object.hasOwn(SORT_OPTIONS, query.sort)) {
      errors.push({
        field: 'sort',
        message: `sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}.`
      });
    } else {
      sort = query.sort;
    }
  }

  let limit = SCORE_LIMITS.DEFAULT_LIST_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit).trim();
    if (!POSITIVE_INT_REGEX.test(rawLimit)) {
      errors.push({
        field: 'limit',
        message: `limit must be an integer between 1 and ${SCORE_LIMITS.MAX_LIST_LIMIT}.`
      });
    } else {
      const parsedLimit = Number.parseInt(rawLimit, 10);
      if (parsedLimit < 1 || parsedLimit > SCORE_LIMITS.MAX_LIST_LIMIT) {
        errors.push({
          field: 'limit',
          message: `limit must be an integer between 1 and ${SCORE_LIMITS.MAX_LIST_LIMIT}.`
        });
      } else {
        limit = parsedLimit;
      }
    }
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid query parameters.', errors);
  }

  return { search, sort, limit };
}

/**
 * Validates a route :id parameter as a positive integer.
 * @param {string} rawId
 * @returns {number}
 */
export function validateScoreId(rawId) {
  if (typeof rawId !== 'string' || !POSITIVE_INT_REGEX.test(rawId)) {
    throw new ValidationError('Score ID must be a positive integer.', [
      { field: 'id', message: 'Invalid score ID format.' }
    ]);
  }
  const id = Number.parseInt(rawId, 10);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError('Score ID must be a positive integer.', [
      { field: 'id', message: 'Invalid score ID range.' }
    ]);
  }
  return id;
}
