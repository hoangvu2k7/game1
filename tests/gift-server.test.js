import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createGameServer } from '../server.cjs';
import { createGiftApi } from '../gift-server.mjs';
import { normalizeCode, MAX_USES, prepareGift } from '../gifts.js';
import { normalizeSave } from '../catalog.js';

const id = () => randomBytes(16).toString('hex');
const rewards = [{ kind: 'coins', amount: 4200 }, { kind: 'vehicle', id: 'buggy' }, { kind: 'gems', amount: 10 }];
const claim = code => ({ code, profile: id(), request: id() });
const redeem = '/api/gifts/redeem';
const codes = '/api/admin/codes';

async function setup(t, options = {}) {
  const password = id();
  const clock = { time: Date.now() };
  const { server, close } = await createGameServer({ gifts: { password, now: () => clock.time, filename: ':memory:', ...options } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { if (server.listening) await close(); });
  const url = 'http://127.0.0.1:' + server.address().port;
  const send = async (path, body, headers = {}) => {
    const res = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
    const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  const login = async () => {
    const result = await send('/api/admin/login', { password });
    assert.equal(result.status, 200);
    const cookie = result.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    return (path, body) => send(path, body, { cookie: cookie.split(';')[0] });
  };
  return { close, send, login, clock, url, password };
}

test('admin routes require a live login, hide private files and do not cache responses', async t => {
  const { send, login, clock, url } = await setup(t);
  assert.equal((await send('/api/admin/session')).data.signedIn, false);
  for (const route of ['/admin', '/admin/', '/admin.html']) {
    const result = await fetch(url + route, { redirect: 'manual' });
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('location'), 'https://hoangvu2k7.github.io/admingame1/');
  }
  for (const route of ['/admin.js', '/admin.css', '/.gift-data/admin-password.txt', '/.gift-data/codes.sqlite', '/gift-server.mjs']) assert.equal((await send(route)).status, 404);
  assert.equal((await send(codes)).status, 401);
  assert.equal((await send(codes, { rewards })).status, 401);
  assert.equal((await send('/api/admin/revoke', {})).status, 401);
  assert.equal((await send('/api/admin/login', { password: 'no' })).status, 401);
  const admin = await login();
  assert.equal((await admin('/api/admin/session')).data.signedIn, true);
  assert.equal((await admin(codes)).headers.get('cache-control'), 'no-store');
  assert.equal((await admin('/api/admin/logout', {})).status, 200);
  assert.equal((await admin(codes)).status, 401);
  const next = await login();
  clock.time += 5 * 3600 * 1000;
  assert.equal((await next(codes)).status, 401);
  const disabled = await setup(t, { password: '' });
  assert.equal((await disabled.send('/api/admin/login', { password: '' })).status, 503);
});

test('admin CORS permits one configured HTTPS origin and preflights bearer requests', async t => {
  const origin = 'https://hoangvu2k7.github.io';
  for (const adminOrigin of ['*', 'https://*.github.io', 'http://localhost', origin + '/admingame1/',
    'https://user@example.org', origin + '?a=1', origin + '#a']) {
    assert.throws(() => createGiftApi({ adminOrigin, filename: ':memory:' }), /GIFT_ADMIN_ORIGIN/);
  }
  const disabled = await setup(t, { adminOrigin: '' });
  assert.equal((await disabled.send('/api/admin/session', null, { origin })).status, 403);
  const { url, send, password } = await setup(t, { adminOrigin: origin + '/' });
  const preflight = origin => fetch(url + codes, { method: 'OPTIONS', headers: {
    origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type',
  } });
  const response = await preflight(origin);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('vary'), 'Origin');
  assert.equal(response.headers.get('access-control-allow-methods'), 'GET, POST');
  assert.equal(response.headers.get('access-control-allow-headers'), 'Content-Type, Authorization');
  assert.equal(response.headers.has('access-control-allow-credentials'), false);
  const other = origin + '.example.org';
  for (const rejected of [await preflight(other), await send('/api/admin/login', { password }, { origin: other })]) {
    assert.equal(rejected.status, 403);
    assert.equal(rejected.headers.has('access-control-allow-origin'), false);
  }
  const signedOut = await send(codes, null, { origin });
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.headers.get('access-control-allow-origin'), origin);
});

test('static admin manages gifts in a separate session with logout and expiry', async t => {
  const origin = 'https://admin.example.org';
  const { send, password, clock, url } = await setup(t, { adminOrigin: origin });
  const login = () => send('/api/admin/login', { password }, { origin });
  const page = await login();
  assert.equal(page.status, 200);
  assert.equal(page.headers.has('set-cookie'), false);
  assert.equal(page.headers.get('access-control-allow-origin'), origin);
  assert.match(page.data.token, /^[a-f0-9]{64}$/);
  const headers = { origin, authorization: 'Bearer ' + page.data.token };
  const local = await send('/api/admin/login', { password }, { origin: url });
  assert.equal(local.data.token, undefined);
  const cookie = local.headers.get('set-cookie').split(';')[0];
  assert.equal((await send(codes, null, { origin, cookie })).status, 401);
  assert.equal((await send(codes, null, { origin, authorization: 'Bearer ' + cookie.split('=')[1] })).status, 401);
  assert.equal((await send(codes, null, { cookie: 'hr_admin=' + page.data.token })).status, 401);
  assert.equal((await send('/api/admin/session', null, headers)).data.signedIn, true);
  const { code } = (await send(codes, { rewards }, headers)).data;
  assert.equal((await send(codes, null, headers)).data.codes[0].code, code);
  assert.equal((await send('/api/admin/revoke', { code }, headers)).status, 200);
  const logout = await send('/api/admin/logout', {}, headers);
  assert.equal(logout.status, 200);
  assert.equal(logout.headers.has('set-cookie'), false);
  assert.equal((await send(codes, null, headers)).status, 401);
  assert.equal((await send(codes, null, { cookie })).data.codes[0].status, 'revoked');
  const next = await login();
  clock.time += 4 * 3600 * 1000;
  assert.equal((await send(codes, null, { origin, authorization: 'Bearer ' + next.data.token })).status, 401);
});

test('a Formula Rossa gift code grants the car and its tuning without charging either currency', async t => {
  const { login, send } = await setup(t);
  const admin = await login();
  const rewards = [{ kind: 'vehicle', id: 'scuderia' }, { kind: 'upgrade', vehicle: 'scuderia', id: 'gearbox', level: 2 }];
  const created = await admin(codes, { rewards });
  assert.equal(created.status, 201);
  const { code } = created.data;
  const result = await send(redeem, claim(code));
  assert.equal(result.status, 200);
  const save = normalizeSave({ coins: 42, events: { gems: 3 } });
  const { next } = prepareGift(save, code, result.data.rewards);
  assert.deepEqual(next.unlocked, ['jeep', 'scuderia']);
  assert.equal(next.upgrades.scuderia.gearbox, 2);
  assert.deepEqual([next.vehicle, next.coins, next.events.gems], ['jeep', 42, 3]);
});

test('creation rejects invalid limits, dates and inventory, and fetches rewards only from its own record', async t => {
  const { send, login, clock } = await setup(t);
  const admin = await login();
  for (const invalid of [{ rewards: [] }, { rewards: [{ kind: 'gems', amount: 1.2 }] },
    { rewards: [{ kind: 'vehicle', id: 'unknown' }] }, { maxUses: -1 }, { maxUses: MAX_USES + 1 },
    { maxUses: 1.5 }, { expiresAt: clock.time }, { expiresAt: 'today' }]) {
    assert.equal((await admin(codes, { rewards, ...invalid })).status, 400);
  }
  assert.equal((await admin(codes)).data.codes.length, 0);
  const created = await admin(codes, { rewards });
  assert.equal(created.status, 201);
  const { code, maxUses } = created.data;
  assert.equal(code, normalizeCode(code));
  assert.equal(maxUses, 1);
  const body = claim(code.toLowerCase().replaceAll('-', ' '));
  const accepted = await send(redeem, { ...body, rewards: [{ kind: 'coins', amount: 999999 }] });
  assert.equal(accepted.status, 200);
  assert.deepEqual(accepted.data, { code, rewards, replayed: false });
  assert.equal(accepted.headers.get('access-control-allow-origin'), '*');
  assert.equal((await send(redeem, claim('not a code'))).status, 400);
  assert.equal((await send(redeem, claim('HR-ABCD-EFGH-2345'))).status, 404);
  assert.equal((await send(redeem, { code })).status, 400);
  assert.equal((await send(redeem, claim(code))).status, 409);
  assert.equal((await admin(codes)).data.codes[0].status, 'exhausted');
});

test('a concurrent final use, a retried request and reopening the database all preserve one claim', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'hillrush-claims-'));
  const filename = join(dir, 'game.sqlite');
  try {
    const first = await setup(t, { filename });
    const admin = await first.login();
    const { code } = (await admin(codes, { rewards })).data;
    const bodies = Array.from({ length: 12 }, () => claim(code));
    const results = await Promise.all(bodies.map(body => first.send(redeem, body)));
    assert.equal(results.filter(r => r.status === 200).length, 1);
    assert.equal(results.filter(r => r.status === 409).length, 11);
    const winner = bodies[results.findIndex(r => r.status === 200)];
    await first.close();
    const second = await setup(t, { filename });
    const retry = await second.send(redeem, winner);
    assert.deepEqual(retry.data, { code, rewards, replayed: true });
    assert.equal((await second.send(redeem, { ...winner, request: id() })).status, 409);
    assert.equal((await second.send(redeem, claim(code))).status, 409);
    const listing = await (await second.login())(codes);
    assert.equal(listing.data.codes[0].used, 1);
    await second.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('shared codes respect one claim per profile, expiration, revocation and pagination', async t => {
  const { send, login, clock } = await setup(t);
  const admin = await login();
  const { code } = (await admin(codes, { rewards, maxUses: 3, expiresAt: clock.time + 3000 })).data;
  const body = claim(code);
  assert.equal((await send(redeem, body)).status, 200);
  assert.equal((await send(redeem, { ...body, request: id() })).status, 409);
  assert.equal((await send(redeem, claim(code))).status, 200);
  clock.time += 3000;
  assert.equal((await send(redeem, claim(code))).status, 410);
  assert.equal((await send(redeem, body)).data.replayed, true);
  const second = (await admin(codes, { rewards })).data.code;
  assert.equal((await admin('/api/admin/revoke', { code: second })).status, 200);
  assert.equal((await send(redeem, claim(second))).status, 410);
  for (let i = 0; i < 30; i++) await admin(codes, { rewards });
  const first = (await admin(codes)).data;
  assert.equal(first.more, true);
  const last = (await admin(codes + '?before=' + first.codes.at(-1).id)).data;
  assert.equal(last.more, false);
  assert.deepEqual(last.codes.map(r => [r.code, r.status, r.used]), [[second, 'revoked', 0], [code, 'expired', 2]]);
});

test('two app instances share the final use through the remote SQL adapter', async t => {
  // Exercise the HTTP transport with an in-process SQLite implementation of
  // the pipeline's typed parameters and result rows. No external account needed.
  const storage = new DatabaseSync(':memory:');
  t.after(() => storage.close());
  const remote = { url: 'libsql://example.test', token: id(), request: async (url, options) => {
    assert.equal(url.href, 'https://example.test/v2/pipeline');
    assert.equal(options.headers.Authorization, 'Bearer ' + remote.token);
    const { requests } = JSON.parse(options.body);
    assert.deepEqual(requests.map(r => r.type), ['execute', 'close']);
    const { sql, args } = requests[0].stmt;
    const params = args.map(cell => cell.type === 'integer' ? Number(cell.value) : cell.type === 'null' ? null : cell.value);
    await new Promise(resolve => setImmediate(resolve));
    const data = storage.prepare(sql).all(...params);
    const cols = Object.keys(data[0] || {}).map(name => ({ name }));
    const rows = data.map(row => Object.values(row).map(value => value === null ? { type: 'null' }
      : { type: Number.isInteger(value) ? 'integer' : 'text', value: String(value) }));
    return Response.json({ results: [{ type: 'ok', response: { type: 'execute', result: { cols, rows } } }, { type: 'ok' }] });
  } };
  const a = await setup(t, { remote }), b = await setup(t, { remote });
  const admin = await a.login();
  const { code } = (await admin(codes, { rewards })).data;
  const requests = [claim(code), claim(code)];
  const results = await Promise.all([a.send(redeem, requests[0]), b.send(redeem, requests[1])]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal((await b.send(redeem, requests[results.findIndex(r => r.status === 200)])).data.replayed, true);
  assert.equal((await admin(codes)).data.codes[0].used, 1);
  assert.equal((await admin('/api/admin/revoke', { code })).status, 200);
  assert.equal((await (await b.login())(codes)).data.codes[0].status, 'revoked');
});
