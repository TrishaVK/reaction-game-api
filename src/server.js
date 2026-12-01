import 'dotenv/config';
import { createApp } from './app.js';
import { createDatabase } from './db/database.js';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DB_PATH || './data/scores.db';

const db = createDatabase(DB_PATH);
const app = createApp({ db });

const server = app.listen(PORT, () => {
  console.log(`Reaction Game + Score API listening on http://localhost:${PORT}`);
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing server and SQLite connection...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
