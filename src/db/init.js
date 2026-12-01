import 'dotenv/config';
import { createDatabase } from './database.js';

const dbPath = process.env.DB_PATH || './data/scores.db';
const db = createDatabase(dbPath);
const row = db.prepare('SELECT COUNT(*) AS totalScores FROM scores').get();
db.close();

console.log(`Database initialized at "${dbPath}" (existing scores: ${row.totalScores}).`);
