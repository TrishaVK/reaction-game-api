import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_name TEXT NOT NULL,
    avg_reaction_ms INTEGER NOT NULL,
    best_reaction_ms INTEGER NOT NULL,
    rounds_count INTEGER NOT NULL DEFAULT 5,
    round_times_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_scores_avg
    ON scores (avg_reaction_ms ASC, best_reaction_ms ASC, id ASC);

  CREATE INDEX IF NOT EXISTS idx_scores_best
    ON scores (best_reaction_ms ASC, avg_reaction_ms ASC, id ASC);

  CREATE INDEX IF NOT EXISTS idx_scores_created
    ON scores (created_at DESC, id DESC);

  CREATE INDEX IF NOT EXISTS idx_scores_player
    ON scores (player_name COLLATE NOCASE);
`;

/**
 * Ensures the scores schema and indexes exist on the given SQLite database.
 * @param {import('better-sqlite3').Database} db
 */
export function initializeSchema(db) {
  db.exec(SCHEMA_SQL);
}

/**
 * Opens a SQLite database connection and initializes its schema.
 * @param {string} dbPath File path or ':memory:'
 * @returns {import('better-sqlite3').Database}
 */
export function createDatabase(dbPath = './data/scores.db') {
  if (dbPath !== ':memory:') {
    const resolvedDir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(resolvedDir, { recursive: true });
  }

  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  initializeSchema(db);
  return db;
}
