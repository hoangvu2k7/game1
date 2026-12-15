import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGiftStore } from './gift-store.mjs';
import { normalizeCode, validRewards, MAX_USES } from './gifts.js';

const dataDir = process.env.GIFT_DATA_DIR || fileURLToPath(new URL('./.gift-data/', import.meta.url));
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const digest = value => createHash('sha256').update(value).digest();
const newCode = () => normalizeCode('HR' + Array.from(randomBytes(12), byte => alphabet[byte & 31]).join(''));
const isId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const sessionSeconds = 4 * 60 * 60;
const pageSize = 30;

// Only the local CLI bootstraps a password. Production must opt in via the host.
export function localAdminPassword() {
  if (process.env.GIFT_ADMIN_PASSWORD || process.env.RENDER || process.env.NODE_ENV === 'production') return process.env.GIFT_ADMIN_PASSWORD;
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = join(dataDir, 'admin-password.txt');
  if (!existsSync(file)) writeFileSync(file, randomBytes(18).toString('base64url'), { flag: 'wx', mode: 0o600 });
  console.log('Hill Rush – mật khẩu quản trị cục bộ trong', file);
  return readFileSync(file, 'utf8').trim();
}

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const selectCodes = 'SELECT *, (SELECT count(*) FROM gift_claims WHERE gift_claims.code = gift_codes.code) AS used FROM gift_codes';
function describe(row, now) {
  const status = row.revoked ? 'revoked' : row.expiresAt && row.expiresAt <= now ? 'expired'
    : row.used >= row.maxUses ? 'exhausted' : 'active';
  return { ...row, rewards: JSON.parse(row.rewards), status };
}

async function createCode(db, { rewards, maxUses = 1, expiresAt = null }, now) {
  if (!validRewards(rewards)) throw new ApiError(400, 'Hãy chọn quà hợp lệ và kiểm tra số lượng.');
  if (!Number.isSafeInteger(maxUses) || maxUses < 1 || maxUses > MAX_USES) throw new ApiError(400, 'Số lượt nhận không hợp lệ.');
  if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > 8640000000000000)) {
    throw new ApiError(400, 'Hạn dùng phải ở tương lai.');
  }
  const insert = `INSERT OR IGNORE INTO gift_codes (code, rewards, createdAt, expiresAt, maxUses)
    VALUES (?, ?, ?, ?, ?) RETURNING *`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const [row] = await db.query(insert, newCode(), JSON.stringify(rewards), now, expiresAt, maxUses);
    if (row) return describe({ ...row, used: 0 }, now);
  }
  throw new ApiError(503, 'Chưa thể tạo mã mới. Hãy thử lại.');
}

async function redeem(db, body, now) {
  const code = normalizeCode(body.code);
  const { profile, request } = body;
  if (!code || !isId(profile) || !isId(request)) throw new ApiError(400, 'Dữ liệu nhận quà không hợp lệ.');
  const [row] = await db.query('SELECT rewards FROM gift_codes WHERE code = ?', code);
  if (!row) throw new ApiError(404, 'Mã quà tặng không tồn tại. Hãy kiểm tra lại mã.');
  const rewards = JSON.parse(row.rewards);
  if (!validRewards(rewards)) throw new ApiError(409, 'Quà này không còn trong danh mục. Hãy liên hệ quản trị viên.');

  // Check capacity, expiry and revocation inside the INSERT. No database lock
  // is held across network calls, even when two servers see the last use.
  const time = now();
  const [created] = await db.query(`INSERT OR IGNORE INTO gift_claims (code, profile, request, claimedAt)
    SELECT code, ?, ?, ? FROM gift_codes WHERE code = ? AND revoked = 0
    AND (expiresAt IS NULL OR expiresAt > ?)
    AND maxUses > (SELECT count(*) FROM gift_claims WHERE gift_claims.code = gift_codes.code)
    RETURNING request`, profile, request, time, code, time);
  if (created) return { code, rewards, replayed: false };

  // A lost reply can be recovered even if the code has since expired.
  const [existing] = await db.query(`SELECT revoked, expiresAt,
    (SELECT request FROM gift_claims WHERE gift_claims.code = gift_codes.code AND profile = ?) AS previous
    FROM gift_codes WHERE code = ?`, profile, code);
  if (existing.previous === request) return { code, rewards, replayed: true };
  if (existing.previous) throw new ApiError(409, 'Bạn đã nhận quà từ mã này.');
  if (existing.revoked) throw new ApiError(410, 'Mã quà tặng đã bị thu hồi.');
  if (existing.expiresAt && existing.expiresAt <= now()) throw new ApiError(410, 'Mã quà tặng đã hết hạn.');
  throw new ApiError(409, 'Mã quà tặng đã hết lượt nhận.');
}

async function readBody(req, maxBytes = 4096) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Cần gửi dữ liệu JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > maxBytes) throw new ApiError(413, 'Dữ liệu quá lớn.');
    chunks.push(part);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* Handled below. */ }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ApiError(400, 'Dữ liệu không hợp lệ.');
  return data;
}

function remoteConfig() {
  const { GIFT_TURSO_URL: url, GIFT_TURSO_TOKEN: token } = process.env;
  return url || token ? { url, token } : null;
}

function parseAdminOrigin(value) {
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== 'https:' || url.hostname.includes('*') || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('GIFT_ADMIN_ORIGIN must be one HTTPS origin without credentials, path, query or fragment.');
  }
  return url.origin;
}

export function createGiftApi({ password = process.env.GIFT_ADMIN_PASSWORD, filename, now = Date.now,
  adminOrigin = process.env.GIFT_ADMIN_ORIGIN ?? (process.env.RENDER ? 'https://hoangvu2k7.github.io' : ''),
  remote = filename ? null : remoteConfig() } = {}) {
  const allowedOrigin = parseAdminOrigin(adminOrigin);
  const cookieSessions = new Map(), pageSessions = new Map(), attempts = new Map();
  const adminHash = password?.trim() ? digest(password) : null;
  let database;
  const db = () => database ??= openGiftStore(filename || join(dataDir, 'codes.sqlite'), remote);
  const temporary = !remote && !process.env.GIFT_DATA_DIR && Boolean(process.env.RENDER);
  function limit(key, max) {
    const time = now();
    if (attempts.size > 4096) {
      for (const [id, entry] of attempts) if (entry.until <= time) attempts.delete(id);
      if (attempts.size > 4096 && !attempts.has(key)) throw new ApiError(429, 'Hãy thử lại sau một phút.');
    }
    if (!attempts.has(key) || attempts.get(key).until <= time) attempts.set(key, { count: 0, until: time + 60_000 });
    if (++attempts.get(key).count > max) throw new ApiError(429, 'Quá nhiều lần thử. Hãy thử lại sau một phút.');
  }
  async function handle(req, res, path) {
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(data));
    };
    try {
      const ip = req.socket.remoteAddress;
      if (path === '/api/gifts/redeem') {
        // A separately hosted static game can redeem codes without admin cookies.
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.method === 'OPTIONS') return reply(204);
        if (req.method !== 'POST') throw new ApiError(405, 'Hãy dùng POST.');
        limit('claim:' + ip, 120);
        const body = await readBody(req);
        return reply(200, await redeem(db(), body, now));
      }
      if (!path.startsWith('/api/admin/')) throw new ApiError(404, 'Không tìm thấy chức năng.');
      res.setHeader('Vary', 'Origin');
      const origin = req.headers.origin;
      const crossOrigin = origin !== undefined && origin !== 'https://' + req.headers.host && origin !== 'http://' + req.headers.host;
      if (crossOrigin) {
        if (origin !== allowedOrigin) throw new ApiError(403, 'Địa chỉ trang quản trị chưa được phép.');
        res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          return reply(204);
        }
      }
      if (!adminHash) throw new ApiError(503, 'Máy chủ chưa đặt GIFT_ADMIN_PASSWORD.');
      // The static admin uses a bearer token, never the game server's cookie.
      const sessions = crossOrigin ? pageSessions : cookieSessions;
      const token = crossOrigin
        ? req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]
        : req.headers.cookie?.match(/(?:^|;\s*)hr_admin=([a-f0-9]{64})(?:;|$)/)?.[1];
      const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
      const setCookie = value => res.setHeader('Set-Cookie', `hr_admin=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${value ? sessionSeconds : 0}${secure ? '; Secure' : ''}`);
      if (path === '/api/admin/login' && req.method === 'POST') {
        limit('login:' + ip, 10);
        const body = await readBody(req);
        if (typeof body.password !== 'string' || !timingSafeEqual(digest(body.password), adminHash)) {
          throw new ApiError(401, 'Mật khẩu quản trị không đúng.');
        }
        attempts.delete('login:' + ip);
        for (const [id, expiry] of sessions) if (expiry <= now() || id === token) sessions.delete(id);
        if (sessions.size >= 64) sessions.delete(sessions.keys().next().value);
        const id = randomBytes(32).toString('hex');
        sessions.set(id, now() + sessionSeconds * 1000);
        if (crossOrigin) return reply(200, { ok: true, temporary, token: id });
        setCookie(id);
        return reply(200, { ok: true, temporary });
      }
      const signedIn = sessions.has(token) && sessions.get(token) > now();
      if (path === '/api/admin/session' && req.method === 'GET') return reply(200, { signedIn, temporary: signedIn && temporary });
      if (!signedIn) throw new ApiError(401, 'Vui lòng đăng nhập lại.');
      if (path === '/api/admin/codes' && req.method === 'GET') {
        const before = Number(new URL(req.url, 'http://localhost').searchParams.get('before') || Number.MAX_SAFE_INTEGER);
        if (!Number.isSafeInteger(before) || before <= 0) throw new ApiError(400, 'Trang không hợp lệ.');
        const rows = await db().query(selectCodes + ' WHERE id < ? ORDER BY id DESC LIMIT ?', before, pageSize + 1);
        const time = now();
        return reply(200, { codes: rows.slice(0, pageSize).map(row => describe(row, time)), more: rows.length > pageSize });
      }
      if (req.method !== 'POST') throw new ApiError(405, 'Phương thức không hợp lệ.');
      const body = await readBody(req, path === '/api/admin/codes' ? 160 * 1024 : 4096);
      if (path === '/api/admin/logout') {
        sessions.delete(token);
        if (!crossOrigin) setCookie('');
        return reply(200, { ok: true });
      }
      if (path === '/api/admin/codes') return reply(201, await createCode(db(), body, now()));
      if (path === '/api/admin/revoke') {
        const code = normalizeCode(body.code);
        if (!code || !(await db().query('UPDATE gift_codes SET revoked = 1 WHERE code = ? RETURNING id', code)).length) throw new ApiError(404, 'Không tìm thấy mã.');
        return reply(200, { ok: true });
      }
      throw new ApiError(404, 'Không tìm thấy chức năng.');
    } catch (error) {
      if (error instanceof ApiError) return reply(error.status, { error: error.message });
      console.error('Gift API error:', error.code || error.name);
      reply(500, { error: 'Máy chủ chưa thể xử lý. Vui lòng thử lại.' });
    }
  }
  return { handle, close: () => database?.close() };
}
