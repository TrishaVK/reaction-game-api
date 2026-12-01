import rateLimit from 'express-rate-limit';

function createRateLimitHandler(message) {
  return (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message
      }
    });
  };
}

/**
 * Builds general API and score submission rate limiters.
 * @param {object} [overrides]
 */
export function createRateLimiters(overrides = {}) {
  const apiWindowMs =
    overrides.apiWindowMs ?? Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
  const apiMax =
    overrides.apiMax ?? Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120);

  const submitWindowMs =
    overrides.submitWindowMs ?? Number(process.env.SCORE_SUBMIT_WINDOW_MS || 60_000);
  const submitMax =
    overrides.submitMax ?? Number(process.env.SCORE_SUBMIT_MAX_REQUESTS || 15);

  const apiLimiter = rateLimit({
    windowMs: apiWindowMs,
    limit: apiMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    handler: createRateLimitHandler('Too many requests. Please slow down and try again shortly.')
  });

  const scoreSubmitLimiter = rateLimit({
    windowMs: submitWindowMs,
    limit: submitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: createRateLimitHandler(
      'Too many score submissions from this IP. Please wait before submitting again.'
    )
  });

  return { apiLimiter, scoreSubmitLimiter };
}
