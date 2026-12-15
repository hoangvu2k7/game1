import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const schema = [
  `CREATE TABLE IF NOT EXISTS gift_codes (
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, rewards TEXT NOT NULL,
    createdAt INTEGER NOT NULL, expiresAt INTEGER, maxUses INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS gift_claims (
    code TEXT NOT NULL REFERENCES gift_codes(code), profile TEXT NOT NULL,
    request TEXT NOT NULL, claimedAt INTEGER NOT NULL, PRIMARY KEY(code, profile)
  )`,
];

function localStore(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  try {
    db.exec('PRAGMA busy_timeout = 3000');
    for (const sql of schema) db.exec(sql);
  } catch (error) { db.close(); throw error; }
  return {
    query: (sql, ...args) => db.prepare(sql).all(...args),
    close: () => db.close(),
  };
}

// Optional durable storage for hosts with ephemeral disks. The database URL
// and token stay on the server. Never fall back to an empty local database.
function tursoStore({ url, token, request = fetch }) {
  if (!url || !token) throw new Error('Set both GIFT_TURSO_URL and GIFT_TURSO_TOKEN.');
  const host = new URL(url.replace(/^(libsql|turso):\/\//, 'https://'));
  if (host.protocol !== 'https:' || host.username || host.password || host.search || host.hash || host.pathname !== '/') {
    throw new Error('GIFT_TURSO_URL must be a database origin.');
  }
  const bind = value => value === null ? { type: 'null' } : { type: typeof value === 'number' ? 'integer' : 'text', value: String(value) };
  const decode = cell => cell.type === 'null' ? null : cell.type === 'integer' ? Number(cell.value) : cell.value;
  // Each operation is one SQL statement. Closing the connection in the same
  // pipeline keeps requests independent and avoids holding a remote lock.
  async function execute(sql, ...args) {
    const stmt = { sql, args: args.map(bind) };
    const response = await request(new URL('/v2/pipeline', host), {
      method: 'POST', signal: AbortSignal.timeout(7500), redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ type: 'execute', stmt }, { type: 'close' }] }),
    });
    if (!response.ok) throw new Error('Gift database unavailable.');
    const { results } = await response.json();
    if (results?.[0]?.type !== 'ok') throw new Error('Gift database query failed.');
    const { cols, rows } = results[0].response.result;
    return rows.map(row => Object.fromEntries(row.map((cell, i) => [cols[i].name, decode(cell)])));
  }
  let ready;
  async function init() { for (const sql of schema) await execute(sql); }
  return {
    async query(sql, ...args) {
      ready ??= init().catch(error => { ready = null; throw error; });
      await ready;
      return execute(sql, ...args);
    },
    close() {},
  };
}

export function openGiftStore(filename, remote) {
  return remote ? tursoStore(remote) : localStore(filename);
}
