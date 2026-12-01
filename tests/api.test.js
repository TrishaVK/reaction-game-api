import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createDatabase } from '../src/db/database.js';

async function startTestServer(rateLimitOptions) {
  const db = createDatabase(':memory:');
  const app = createApp({ db, rateLimitOptions });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { db, server, baseUrl };
}

async function stopTestServer({ db, server }) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  db.close();
}

describe('Score API integration tests', () => {
  let ctx;

  before(async () => {
    ctx = await startTestServer({
      apiMax: 500,
      submitMax: 200
    });
  });

  after(async () => {
    await stopTestServer(ctx);
  });

  beforeEach(() => {
    ctx.db.exec("DELETE FROM scores; DELETE FROM sqlite_sequence WHERE name = 'scores';");
  });

  it('GET /api/health returns healthy database status', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'connected');
    assert.equal(typeof body.timestamp, 'string');
  });

  it('POST /api/scores validates and persists a 5-round score', async () => {
    const payload = {
      playerName: 'NeonRunner',
      roundTimes: [230, 198, 215, 222, 210],
      avgReactionMs: 215,
      bestReactionMs: 198
    };

    const res = await fetch(`${ctx.baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.id, 1);
    assert.equal(body.data.playerName, 'NeonRunner');
    assert.equal(body.data.avgReactionMs, 215);
    assert.equal(body.data.bestReactionMs, 198);
    assert.deepEqual(body.data.roundTimes, [230, 198, 215, 222, 210]);
  });

  it('POST /api/scores rejects implausible or malformed payloads with 400', async () => {
    const invalidRes = await fetch(`${ctx.baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerName: 'X',
        roundTimes: [50, 200, 210, 220, 230]
      })
    });
    assert.equal(invalidRes.status, 400);
    const invalidBody = await invalidRes.json();
    assert.equal(invalidBody.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(invalidBody.error.details));

    const badJsonRes = await fetch(`${ctx.baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json'
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.error.code, 'INVALID_JSON');
  });

  it('GET /api/scores returns top 10 ordered by lowest avgReactionMs and supports search & sort', async () => {
    const entries = [];
    for (let i = 1; i <= 12; i += 1) {
      entries.push({
        playerName: i % 2 === 0 ? `Alpha_${i}` : `Beta_${i}`,
        avgReactionMs: 320 - i * 10, // 310 down to 200
        bestReactionMs: 280 - i * 12 // 268 down to 136
      });
    }

    for (const entry of entries) {
      const res = await fetch(`${ctx.baseUrl}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
      assert.equal(res.status, 201);
    }

    // Default top 10 lowest avg first
    const topRes = await fetch(`${ctx.baseUrl}/api/scores`);
    assert.equal(topRes.status, 200);
    const topBody = await topRes.json();
    assert.equal(topBody.data.length, 10);
    assert.equal(topBody.data[0].avgReactionMs, 200);
    assert.equal(topBody.data[9].avgReactionMs, 290);

    // Search filter (case-insensitive)
    const searchRes = await fetch(`${ctx.baseUrl}/api/scores?search=alpha`);
    assert.equal(searchRes.status, 200);
    const searchBody = await searchRes.json();
    assert.equal(searchBody.data.length, 6);
    assert.ok(searchBody.data.every((item) => item.playerName.startsWith('Alpha_')));

    // Wildcard characters in search are escaped literally
    const wildcardRes = await fetch(`${ctx.baseUrl}/api/scores?search=%25`);
    assert.equal(wildcardRes.status, 200);
    const wildcardBody = await wildcardRes.json();
    assert.equal(wildcardBody.data.length, 0);

    // Sort by newest
    const newestRes = await fetch(`${ctx.baseUrl}/api/scores?sort=newest&limit=3`);
    assert.equal(newestRes.status, 200);
    const newestBody = await newestRes.json();
    assert.equal(newestBody.data.length, 3);
    assert.equal(newestBody.data[0].playerName, 'Alpha_12');
  });

  it('GET /api/scores/:id handles valid, missing, and invalid IDs', async () => {
    const createRes = await fetch(`${ctx.baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerName: 'SoloAce',
        roundTimes: [200, 210, 220, 230, 240]
      })
    });
    const created = (await createRes.json()).data;

    const getRes = await fetch(`${ctx.baseUrl}/api/scores/${created.id}`);
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.data.playerName, 'SoloAce');

    const missingRes = await fetch(`${ctx.baseUrl}/api/scores/9999`);
    assert.equal(missingRes.status, 404);

    const invalidRes = await fetch(`${ctx.baseUrl}/api/scores/not-a-number`);
    assert.equal(invalidRes.status, 400);
  });

  it('enforces rate limiting on POST /api/scores', async () => {
    const limitedCtx = await startTestServer({
      apiWindowMs: 60_000,
      apiMax: 100,
      submitWindowMs: 60_000,
      submitMax: 2
    });

    try {
      const payload = {
        playerName: 'RateTester',
        roundTimes: [210, 220, 230, 240, 250]
      };

      const first = await fetch(`${limitedCtx.baseUrl}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const second = await fetch(`${limitedCtx.baseUrl}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const third = await fetch(`${limitedCtx.baseUrl}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      assert.equal(first.status, 201);
      assert.equal(second.status, 201);
      assert.equal(third.status, 429);
      const body = await third.json();
      assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
    } finally {
      await stopTestServer(limitedCtx);
    }
  });
});
