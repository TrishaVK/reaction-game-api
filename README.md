# Mini Browser Game + Score API

A full-stack reaction-time web game (**NeonPulse**) backed by a RESTful **Node.js + Express + SQLite (`better-sqlite3`)** Score API with server-side validation, parameterized SQL queries, rate limiting, and automated tests.

## Project Structure

```text
reaction_game_api/
├── public/                 # Responsive dark neon frontend (HTML/CSS/ES modules)
│   ├── index.html          # Game arena, HUD, and live leaderboard UI
│   ├── styles.css          # Dark theme with neon cyan & purple accents
│   ├── api.js              # Fetch wrapper for /api/* endpoints
│   └── game.js             # 5-round state machine, early-click guard, keyboard/mouse input
├── src/
│   ├── db/
│   │   ├── database.js     # SQLite connection, WAL mode, and schema initialization
│   │   ├── init.js         # Standalone DB initializer script (`npm run db:init`)
│   │   └── scoresRepository.js # Parameterized SQLite queries
│   ├── middleware/
│   │   ├── errorHandler.js # Structured JSON error classes & Express error middleware
│   │   └── rateLimiter.js  # General API & score submission rate limits
│   ├── routes/
│   │   ├── healthRoutes.js # GET /api/health
│   │   └── scoresRoutes.js # POST /api/scores, GET /api/scores, GET /api/scores/:id
│   ├── validation/
│   │   └── scoreValidation.js # Input bounds, query allowlists, ID validation
│   ├── app.js              # Express app factory (testable without binding a port)
│   └── server.js           # HTTP server entrypoint & graceful shutdown
├── tests/
│   ├── validation.test.js  # Unit tests for payload, query, and ID validation
│   └── api.test.js         # End-to-end API integration tests (Node test runner)
├── .env.example
├── .gitignore
└── package.json
```

## Setup & Running Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment (optional)**
   ```bash
   cp .env.example .env
   ```

3. **Initialize the SQLite database**
   ```bash
   npm run db:init
   ```

4. **Run automated tests**
   ```bash
   npm test
   ```

5. **Start the server**
   ```bash
   npm start
   ```
   Open `http://localhost:3000` in your browser.

## API Endpoints

### `GET /api/health`
Checks server uptime and SQLite database connectivity.
- **200 OK**: `{ "status": "ok", "database": "connected", "uptimeSeconds": 12, "timestamp": "..." }`

### `POST /api/scores`
Validates and stores a completed 5-round run.
- **Request Body** (JSON):
  ```json
  {
    "playerName": "Cyber_Fox",
    "roundTimes": [230, 198, 215, 222, 210],
    "avgReactionMs": 215,
    "bestReactionMs": 198
  }
  ```
  *(If `roundTimes` is omitted, `avgReactionMs` and `bestReactionMs` are both required and validated against plausible bounds.)*
- **201 Created**: `{ "data": { "id": 1, "playerName": "Cyber_Fox", "avgReactionMs": 215, "bestReactionMs": 198, "roundsCount": 5, "roundTimes": [...], "createdAt": "..." } }`
- **400 Bad Request**: Structured `VALIDATION_ERROR` or `INVALID_JSON`.
- **429 Too Many Requests**: Triggered when score submission rate limit is exceeded.

### `GET /api/scores`
Returns top scores (default: top 10 ordered by lowest `avgReactionMs` first).
- **Query Params**:
  - `search` (or `q`): Case-insensitive substring filter on `playerName` (wildcards escaped).
  - `sort`: `avg_asc` (default), `best_asc`, `newest`, `avg_desc`.
  - `limit`: Integer `1..50` (default `10`).

### `GET /api/scores/:id`
Fetches a single score run by positive integer ID, including its 5 round times.
- **200 OK** / **400 Bad Request** / **404 Not Found**.

## Why Client-Submitted Scores Must Be Validated Server-Side

In any browser-based game, the client runs in an untrusted environment where users can open DevTools, intercept network requests, or forge `POST /api/scores` payloads directly via `curl` or scripts. Client-side checks improve UX (e.g., immediate form feedback and preventing accidental early clicks or duplicate submissions), but they provide **zero security**.

Server-side validation is mandatory to protect data integrity and leaderboard fairness:
- **Plausible bounds enforcement**: Rejects physiologically impossible or tampered values (e.g., `< 100 ms` bot clicks, negative numbers, `NaN`, or `> 5000 ms` stalls).
- **Server-derived consistency**: Recomputes `avgReactionMs` and `bestReactionMs` from `roundTimes` and rejects mismatched summary payloads.
- **Input sanitization & SQL safety**: Enforces strict `playerName` length/character rules, allowlists `ORDER BY` sort keys, and uses parameterized SQLite queries to prevent SQL injection and stored XSS.
- **Rate limiting**: Throttles automated leaderboard spam from a single IP.
