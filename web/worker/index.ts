/**
 * Бүртгэл ба синк. Нууц үг, сэргээх код, санхүүгийн мэдээлэл энд ирэхгүй:
 * хөтөч нууц үгээс гаргасан түлхүүр (auth) болон шифрлэсэн мэдээллийг л илгээнэ.
 */
const SESSION_DAYS = 180;
const MAX_BODY = 1_500_000;
const COOKIE = '__Host-session';
const KEY = /^[A-Za-z0-9+/]{43}=$/;
const SEALED = /^[A-Za-z0-9+/]{40,400}={0,2}$/;
const NAME = /^[\p{L}\p{N}._-]{3,40}$/u;

class Fail extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const hash = async (s: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const cookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const tokenHash = async (req: Request) => {
  const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-session=([\w-]{43})/)?.[1];
  if (!token) throw new Fail(401, 'session');
  return hash(token);
};

async function text(req: Request) {
  const size = Number(req.headers.get('Content-Length') ?? NaN);
  if (!(size >= 0)) throw new Fail(411, 'length');
  if (size > MAX_BODY) throw new Fail(413, 'too-large');
  return req.text();
}
async function fields<K extends string>(req: Request, shape: Record<K, RegExp>): Promise<Record<K, string>> {
  let raw: unknown;
  try { raw = JSON.parse(await text(req)); } catch (e) { if (e instanceof Fail) throw e; throw new Fail(400, 'bad-request'); }
  const out = {} as Record<K, string>;
  for (const k of Object.keys(shape) as K[]) {
    const v = (raw as Record<string, unknown> | null)?.[k];
    if (typeof v !== 'string' || !shape[k].test(v)) throw new Fail(400, 'bad-request');
    out[k] = v;
  }
  return out;
}
const vaultText = (s: string) => { if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) throw new Fail(400, 'bad-request'); return s; };

async function newSession(db: D1Database, userId: string) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const now = Date.now();
  return {
    save: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await hash(token), userId, now + SESSION_DAYS * 86_400_000),
    header: { 'Set-Cookie': cookie(token, SESSION_DAYS * 86_400) },
  };
}
async function limit(env: Env, req: Request, name: string) {
  for (const key of [`ip:${req.headers.get('CF-Connecting-IP') ?? ''}`, `name:${name}`]) if (!(await env.AUTH_LIMIT.limit({ key })).success) throw new Fail(429, 'slow-down');
}
/** Идэвхтэй сессийн хэрэглэгч */
async function sessionUser(env: Env, req: Request) {
  const token = await tokenHash(req);
  const user = await env.DB.prepare('SELECT u.id, u.name, u.auth_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(token, Date.now()).first<{ id: string; name: string; auth_hash: string }>();
  if (!user) throw new Fail(401, 'session');
  return user;
}

const routes: Record<string, (req: Request, env: Env, url: URL) => Promise<Response>> = {
  async 'POST /api/signup'(req, env) {
    const f = await fields(req, { name: NAME, auth: KEY, recovery: KEY, keyPassword: SEALED, keyRecovery: SEALED, data: /^[A-Za-z0-9+/]+={0,2}$/ });
    await limit(env, req, f.name);
    const id = crypto.randomUUID(), now = Date.now(), s = await newSession(env.DB, id);
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO users (id, name, auth_hash, recovery_hash, key_password, key_recovery, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, f.name, await hash(f.auth), await hash(f.recovery), f.keyPassword, f.keyRecovery, now),
        env.DB.prepare('INSERT INTO vaults (user_id, version, data, updated_at) VALUES (?, 1, ?, ?)').bind(id, f.data, now),
        s.save,
      ]);
    } catch (e) {
      if (String(e).includes('UNIQUE constraint failed: users.name')) throw new Fail(409, 'name-taken');
      throw e;
    }
    return json({ version: 1 }, 201, s.header);
  },
  async 'POST /api/login'(req, env) {
    const f = await fields(req, { name: NAME, auth: KEY });
    await limit(env, req, f.name);
    const u = await env.DB.prepare('SELECT id, key_password FROM users WHERE name = ? AND auth_hash = ?').bind(f.name, await hash(f.auth)).first<{ id: string; key_password: string }>();
    if (!u) throw new Fail(403, 'wrong');
    const s = await newSession(env.DB, u.id);
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(u.id, Date.now()), s.save]);
    return json({ key: u.key_password }, 200, s.header);
  },
  /** Сэргээх код зөв бол түүгээр нээгдэх түлхүүрийг өгнө */
  async 'POST /api/recover'(req, env) {
    const f = await fields(req, { name: NAME, recovery: KEY });
    await limit(env, req, f.name);
    const u = await env.DB.prepare('SELECT key_recovery FROM users WHERE name = ? AND recovery_hash = ?').bind(f.name, await hash(f.recovery)).first<{ key_recovery: string }>();
    if (!u) throw new Fail(403, 'wrong');
    return json({ key: u.key_recovery });
  },
  async 'POST /api/reset'(req, env) {
    const f = await fields(req, { name: NAME, recovery: KEY, auth: KEY, keyPassword: SEALED });
    await limit(env, req, f.name);
    const u = await env.DB.prepare('SELECT id FROM users WHERE name = ? AND recovery_hash = ?').bind(f.name, await hash(f.recovery)).first<{ id: string }>();
    if (!u) throw new Fail(403, 'wrong');
    const s = await newSession(env.DB, u.id);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET auth_hash = ?, key_password = ? WHERE id = ?').bind(await hash(f.auth), f.keyPassword, u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
      s.save,
    ]);
    return json({}, 200, s.header);
  },
  /** Нууц үг солих. Бусад төхөөрөмж дахин нэвтэрнэ */
  async 'POST /api/password'(req, env) {
    const f = await fields(req, { auth: KEY, newAuth: KEY, keyPassword: SEALED });
    const u = await sessionUser(env, req);
    await limit(env, req, u.name);
    if (u.auth_hash !== await hash(f.auth)) throw new Fail(403, 'wrong');
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET auth_hash = ?, key_password = ? WHERE id = ?').bind(await hash(f.newAuth), f.keyPassword, u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(u.id, await tokenHash(req)),
    ]);
    return json({});
  },
  async 'POST /api/logout'(req, env) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await tokenHash(req)).run();
    return json({}, 200, { 'Set-Cookie': cookie('', 0) });
  },
  async 'POST /api/delete'(req, env) {
    const f = await fields(req, { auth: KEY });
    const u = await sessionUser(env, req);
    await limit(env, req, u.name);
    if (u.auth_hash !== await hash(f.auth)) throw new Fail(403, 'wrong');
    await env.DB.batch(['DELETE FROM vaults WHERE user_id = ?', 'DELETE FROM sessions WHERE user_id = ?', 'DELETE FROM users WHERE id = ?'].map((q) => env.DB.prepare(q).bind(u.id)));
    return json({}, 200, { 'Set-Cookie': cookie('', 0) });
  },
  async 'GET /api/vault'(req, env, url) {
    const since = Number(url.searchParams.get('since') ?? 0);
    const v = await env.DB.prepare('SELECT v.version, CASE WHEN v.version = ?1 THEN NULL ELSE v.data END AS data FROM sessions s JOIN vaults v ON v.user_id = s.user_id WHERE s.token_hash = ?2 AND s.expires_at > ?3').bind(since, await tokenHash(req), Date.now()).first<{ version: number; data: string | null }>();
    if (!v) throw new Fail(401, 'session');
    return json(v);
  },
  async 'PUT /api/vault'(req, env, url) {
    const version = Number(url.searchParams.get('version'));
    if (!Number.isInteger(version) || version < 1) throw new Fail(400, 'bad-request');
    const data = vaultText(await text(req)), token = await tokenHash(req), now = Date.now();
    // Өөр төхөөрөмж түрүүлж хадгалсан бол дарж бичихгүй.
    const r = await env.DB.prepare('UPDATE vaults SET data = ?, version = version + 1, updated_at = ? WHERE version = ? AND user_id = (SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?)').bind(data, now, version, token, now).run();
    if (r.meta.changes) return json({ version: version + 1 });
    await sessionUser(env, req);
    throw new Fail(409, 'conflict');
  },
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) throw new Fail(404, 'not-found');
      if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) throw new Fail(403, 'origin');
      return await route(req, env, url);
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.code }, e.status);
      console.error(JSON.stringify({ message: 'api failure', path: url.pathname, error: String(e) }));
      return json({ error: 'server' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
