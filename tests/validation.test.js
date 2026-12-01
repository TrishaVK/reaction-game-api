import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateListQuery,
  validateScoreId,
  validateScorePayload
} from '../src/validation/scoreValidation.js';
import { ValidationError } from '../src/middleware/errorHandler.js';

describe('validateScorePayload', () => {
  it('accepts valid 5-round payload and derives avg and best times', () => {
    const result = validateScorePayload({
      playerName: '  Cyber_Fox  ',
      roundTimes: [240, 210, 225, 195, 230]
    });

    assert.equal(result.playerName, 'Cyber_Fox');
    assert.equal(result.avgReactionMs, 220);
    assert.equal(result.bestReactionMs, 195);
    assert.equal(result.roundsCount, 5);
    assert.deepEqual(result.roundTimes, [240, 210, 225, 195, 230]);
  });

  it('accepts summary-only payload within plausible bounds', () => {
    const result = validateScorePayload({
      playerName: 'Nova-7',
      avgReactionMs: 265,
      bestReactionMs: 215
    });

    assert.equal(result.playerName, 'Nova-7');
    assert.equal(result.avgReactionMs, 265);
    assert.equal(result.bestReactionMs, 215);
    assert.equal(result.roundTimes, null);
  });

  it('rejects invalid player names', () => {
    assert.throws(
      () => validateScorePayload({ playerName: 'A', roundTimes: [200, 210, 220, 230, 240] }),
      ValidationError
    );
    assert.throws(
      () =>
        validateScorePayload({
          playerName: 'WayTooLongPlayerName12345',
          roundTimes: [200, 210, 220, 230, 240]
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateScorePayload({
          playerName: '<script>alert(1)</script>',
          roundTimes: [200, 210, 220, 230, 240]
        }),
      ValidationError
    );
  });

  it('rejects implausible reaction times below 100ms or above 5000ms', () => {
    assert.throws(
      () => validateScorePayload({ playerName: 'Bot', roundTimes: [45, 200, 210, 220, 230] }),
      ValidationError
    );
    assert.throws(
      () => validateScorePayload({ playerName: 'AFK', roundTimes: [200, 210, 5200, 220, 230] }),
      ValidationError
    );
    assert.throws(
      () => validateScorePayload({ playerName: 'Fast', avgReactionMs: 80, bestReactionMs: 70 }),
      ValidationError
    );
  });

  it('rejects wrong round count or tampered summary fields', () => {
    assert.throws(
      () => validateScorePayload({ playerName: 'ShortRun', roundTimes: [200, 210, 220, 230] }),
      ValidationError
    );
    assert.throws(
      () =>
        validateScorePayload({
          playerName: 'Tamper',
          roundTimes: [250, 260, 270, 280, 290],
          avgReactionMs: 120,
          bestReactionMs: 250
        }),
      ValidationError
    );
    assert.throws(
      () => validateScorePayload({ playerName: 'BadMath', avgReactionMs: 200, bestReactionMs: 250 }),
      ValidationError
    );
  });
});

describe('validateListQuery', () => {
  it('returns default query values when omitted', () => {
    assert.deepEqual(validateListQuery({}), {
      search: '',
      sort: 'avg_asc',
      limit: 10
    });
  });

  it('rejects unsupported sort values and out-of-range limits', () => {
    assert.throws(
      () => validateListQuery({ sort: 'avg_reaction_ms; DROP TABLE scores' }),
      ValidationError
    );
    assert.throws(() => validateListQuery({ limit: '0' }), ValidationError);
    assert.throws(() => validateListQuery({ limit: '100' }), ValidationError);
    assert.throws(() => validateListQuery({ limit: 'abc' }), ValidationError);
  });
});

describe('validateScoreId', () => {
  it('parses valid positive integer IDs and rejects malformed ones', () => {
    assert.equal(validateScoreId('1'), 1);
    assert.equal(validateScoreId('42'), 42);
    assert.throws(() => validateScoreId('0'), ValidationError);
    assert.throws(() => validateScoreId('-5'), ValidationError);
    assert.throws(() => validateScoreId('12abc'), ValidationError);
  });
});
