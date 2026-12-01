import { SORT_OPTIONS } from '../validation/scoreValidation.js';

function mapScoreRow(row) {
  if (!row) {
    return null;
  }

  let roundTimes = null;
  if (row.round_times_json) {
    try {
      roundTimes = JSON.parse(row.round_times_json);
    } catch {
      roundTimes = null;
    }
  }

  return {
    id: row.id,
    playerName: row.player_name,
    avgReactionMs: row.avg_reaction_ms,
    bestReactionMs: row.best_reaction_ms,
    roundsCount: row.rounds_count,
    roundTimes,
    createdAt: row.created_at
  };
}

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Inserts a validated score row into SQLite using parameterized queries.
 * @param {import('better-sqlite3').Database} db
 * @param {{playerName: string, avgReactionMs: number, bestReactionMs: number, roundsCount: number, roundTimes: number[] | null}} score
 */
export function createScore(db, score) {
  const stmt = db.prepare(`
    INSERT INTO scores (player_name, avg_reaction_ms, best_reaction_ms, rounds_count, round_times_json)
    VALUES (@playerName, @avgReactionMs, @bestReactionMs, @roundsCount, @roundTimesJson)
  `);

  const result = stmt.run({
    playerName: score.playerName,
    avgReactionMs: score.avgReactionMs,
    bestReactionMs: score.bestReactionMs,
    roundsCount: score.roundsCount,
    roundTimesJson: score.roundTimes ? JSON.stringify(score.roundTimes) : null
  });

  return getScoreById(db, Number(result.lastInsertRowid));
}

/**
 * Queries top scores with optional parameterized search and allowlisted sorting.
 * @param {import('better-sqlite3').Database} db
 * @param {{search: string, sort: keyof typeof SORT_OPTIONS, limit: number}} options
 */
export function listScores(db, { search, sort, limit }) {
  const orderByClause = SORT_OPTIONS[sort] || SORT_OPTIONS.avg_asc;

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const rows = db
      .prepare(
        `
        SELECT id, player_name, avg_reaction_ms, best_reaction_ms, rounds_count, round_times_json, created_at
        FROM scores
        WHERE player_name LIKE ? ESCAPE '\\'
        ORDER BY ${orderByClause}
        LIMIT ?
      `
      )
      .all(pattern, limit);
    return rows.map(mapScoreRow);
  }

  const rows = db
    .prepare(
      `
      SELECT id, player_name, avg_reaction_ms, best_reaction_ms, rounds_count, round_times_json, created_at
      FROM scores
      ORDER BY ${orderByClause}
      LIMIT ?
    `
    )
    .all(limit);

  return rows.map(mapScoreRow);
}

/**
 * Fetches a single score record by ID.
 * @param {import('better-sqlite3').Database} db
 * @param {number} id
 */
export function getScoreById(db, id) {
  const row = db
    .prepare(
      `
      SELECT id, player_name, avg_reaction_ms, best_reaction_ms, rounds_count, round_times_json, created_at
      FROM scores
      WHERE id = ?
    `
    )
    .get(id);

  return mapScoreRow(row);
}

/**
 * Checks database connectivity for health probes.
 * @param {import('better-sqlite3').Database} db
 */
export function checkDatabaseHealth(db) {
  const row = db.prepare('SELECT 1 AS ok').get();
  return row?.ok === 1;
}
