/**
 * Бүртгэл ба синк. Нууц үг, сэргээх код, санхүүгийн мэдээлэл энд ирэхгүй:
 * хөтөч нууц үгээс гаргасан түлхүүр (auth) болон шифрлэсэн мэдээллийг л илгээнэ.
 */
export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;
/** Нэг транзакц. Алдаа шидвэл буцаана. */
export type Db = <T>(work: (q: Query) => Promise<T>) => Promise<T>;

const SESSION_DAYS = 180;
const MAX_BODY = 1_000_000;
/** Баазыг бусад аппууд хуваалцдаг тул энэ аппын эзлэх зайг хязгаарлана. */
const MAX_STORAGE = 100_000_000;
const KEY = /^[A-Za-z0-9+/]{43}=$/;
const SEALED = /^[A-Za-z0-9+/]{40,400}={0,2}$/;
const DATA = /^[A-Za-z0-9+/]+={0,2}$/;
const NAME = /^[\p{L}\p{N}._-]{3,40}$/u;
// Cookie ашигладаггүй, токеныг хөтөч өөрөө нэмдэггүй тул бүх origin-д нээлттэй байж болно.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, PUT', 'Access-Control-Max-Age': '86400' };

class Fail extends Error {
  readonly status: number; readonly code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const hash = async (s: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

async function body(req: Request) {
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) throw new Fail(413, 'too-large');
  let size = 0, out = '';
  const decoder = new TextDecoder();
  for await (const part of (req.body ?? []) as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > MAX_BODY) throw new Fail(413, 'too-large');
    out += decoder.decode(part, { stream: true });
  }
  return out;
}
async function fields<K extends string>(req: Request, shape: Record<K, RegExp>): Promise<Record<K, string>> {
  const text = await body(req);
  let raw: Record<string, unknown> | null;
  try { raw = JSON.parse(text); } catch { throw new Fail(400, 'bad-request'); }
  const out = {} as Record<K, string>;
  for (const k of Object.keys(shape) as K[]) {
    const v = raw?.[k];
    if (typeof v !== 'string' || !shape[k].test(v)) throw new Fail(400, 'bad-request');
    out[k] = v;
  }
  return out;
}
const tokenHash = (req: Request) => {
  const token = req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
  if (!token) throw new Fail(401, 'session');
  return hash(token);
};
async function newSession(q: Query, userId: string) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32)));
  await q(`insert into minii_sankhuu.sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [await hash(token), userId]);
  return token;
}
/** Тусдаа транзакц: буруу нууц үгтэй оролдлого буцаагдсан ч тоологдоно. */
async function limit(db: Db, req: Request, action: string, name: string) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const checks: [string, number][] = [[await hash(`ip:${action}:${ip}`), action === 'signup' ? 10 : 40], [await hash(`name:${action}:${name}`), 15]];
  const over = await db(async (q) => {
    await q(`delete from minii_sankhuu.attempts where slot < now() - interval '1 day'`);
    let over = false;
    for (const [key, max] of checks) {
      const [r] = await q<{ count: number }>(`insert into minii_sankhuu.attempts (key, slot) values ($1, date_bin('10 minutes', now(), 'epoch')) on conflict (key, slot) do update set count = minii_sankhuu.attempts.count + 1 returning count`, [key]);
      if (r.count > max) over = true;
    }
    return over;
  });
  if (over) throw new Fail(429, 'slow-down');
}
async function room(q: Query) {
  const [r] = await q<{ full: boolean }>(`select pg_total_relation_size('minii_sankhuu.vaults') > ${MAX_STORAGE} as full`);
  if (r.full) throw new Fail(507, 'storage');
}
async function sessionUser(q: Query, token: string) {
  const [u] = await q<{ id: string; name: string }>(`select u.id, u.name from minii_sankhuu.sessions s join minii_sankhuu.users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [token]);
  if (!u) throw new Fail(401, 'session');
  return u;
}

type Route = (req: Request, db: Db, url: URL) => Promise<Response>;
const routes: Record<string, Route> = {
  async 'POST signup'(req, db) {
    const f = await fields(req, { name: NAME, auth: KEY, recovery: KEY, keyPassword: SEALED, keyRecovery: SEALED, data: DATA });
    await limit(db, req, 'signup', f.name);
    const auth = await hash(f.auth), recovery = await hash(f.recovery);
    return db(async (q) => {
      await room(q);
      const [u] = await q<{ id: string }>(`insert into minii_sankhuu.users (name, auth_hash, recovery_hash, key_password, key_recovery) values ($1, $2, $3, $4, $5) on conflict (name) do nothing returning id`, [f.name, auth, recovery, f.keyPassword, f.keyRecovery]);
      if (!u) throw new Fail(409, 'name-taken');
      await q(`insert into minii_sankhuu.vaults (user_id, data) values ($1, $2)`, [u.id, f.data]);
      return json({ version: 1, token: await newSession(q, u.id) }, 201);
    });
  },
  async 'POST login'(req, db) {
    const f = await fields(req, { name: NAME, auth: KEY });
    await limit(db, req, 'login', f.name);
    const auth = await hash(f.auth);
    return db(async (q) => {
      const [u] = await q<{ id: string; key_password: string }>(`select id, key_password from minii_sankhuu.users where name = $1 and auth_hash = $2`, [f.name, auth]);
      if (!u) throw new Fail(403, 'wrong');
      await q(`delete from minii_sankhuu.sessions where user_id = $1 and expires_at < now()`, [u.id]);
      return json({ key: u.key_password, token: await newSession(q, u.id) });
    });
  },
  /** Сэргээх код зөв бол түүгээр нээгдэх түлхүүрийг өгнө */
  async 'POST recover'(req, db) {
    const f = await fields(req, { name: NAME, recovery: KEY });
    await limit(db, req, 'recover', f.name);
    const recovery = await hash(f.recovery);
    const [u] = await db((q) => q<{ key_recovery: string }>(`select key_recovery from minii_sankhuu.users where name = $1 and recovery_hash = $2`, [f.name, recovery]));
    if (!u) throw new Fail(403, 'wrong');
    return json({ key: u.key_recovery });
  },
  async 'POST reset'(req, db) {
    const f = await fields(req, { name: NAME, recovery: KEY, auth: KEY, keyPassword: SEALED });
    await limit(db, req, 'recover', f.name);
    const recovery = await hash(f.recovery), auth = await hash(f.auth);
    return db(async (q) => {
      const [u] = await q<{ id: string }>(`update minii_sankhuu.users set auth_hash = $1, key_password = $2 where name = $3 and recovery_hash = $4 returning id`, [auth, f.keyPassword, f.name, recovery]);
      if (!u) throw new Fail(403, 'wrong');
      await q(`delete from minii_sankhuu.sessions where user_id = $1`, [u.id]);
      return json({ token: await newSession(q, u.id) });
    });
  },
  /** Нууц үг солих. Бусад төхөөрөмж дахин нэвтэрнэ */
  async 'POST password'(req, db) {
    const f = await fields(req, { auth: KEY, newAuth: KEY, keyPassword: SEALED }), token = await tokenHash(req);
    const u = await db((q) => sessionUser(q, token));
    await limit(db, req, 'login', u.name);
    const auth = await hash(f.auth), next = await hash(f.newAuth);
    return db(async (q) => {
      const r = await q(`update minii_sankhuu.users set auth_hash = $1, key_password = $2 where id = $3 and auth_hash = $4 returning id`, [next, f.keyPassword, u.id, auth]);
      if (!r.length) throw new Fail(403, 'wrong');
      await q(`delete from minii_sankhuu.sessions where user_id = $1 and token_hash <> $2`, [u.id, token]);
      return json({});
    });
  },
  async 'POST logout'(req, db) {
    const token = await tokenHash(req);
    await db((q) => q(`delete from minii_sankhuu.sessions where token_hash = $1`, [token]));
    return json({});
  },
  async 'POST delete'(req, db) {
    const f = await fields(req, { auth: KEY }), token = await tokenHash(req);
    const u = await db((q) => sessionUser(q, token));
    await limit(db, req, 'login', u.name);
    const auth = await hash(f.auth);
    const r = await db((q) => q(`delete from minii_sankhuu.users where id = $1 and auth_hash = $2 returning id`, [u.id, auth]));
    if (!r.length) throw new Fail(403, 'wrong');
    return json({});
  },
  async 'GET vault'(req, db, url) {
    const since = Number(url.searchParams.get('since') ?? 0), token = await tokenHash(req);
    if (!Number.isSafeInteger(since) || Math.abs(since) > 2e9) throw new Fail(400, 'bad-request');
    const [v] = await db((q) => q<{ version: number; data: string | null }>(`select v.version, case when v.version = $1::int then null else v.data end as data from minii_sankhuu.sessions s join minii_sankhuu.vaults v on v.user_id = s.user_id where s.token_hash = $2 and s.expires_at > now()`, [since, token]));
    if (!v) throw new Fail(401, 'session');
    return json(v);
  },
  async 'PUT vault'(req, db, url) {
    const version = Number(url.searchParams.get('version')), token = await tokenHash(req);
    if (!Number.isInteger(version) || version < 1 || version > 2e9) throw new Fail(400, 'bad-request');
    const data = await body(req);
    if (!DATA.test(data)) throw new Fail(400, 'bad-request');
    return db(async (q) => {
      const u = await sessionUser(q, token);
      await room(q);
      // Өөр төхөөрөмж түрүүлж хадгалсан бол дарж бичихгүй.
      const [v] = await q<{ version: number }>(`update minii_sankhuu.vaults set data = $1, version = version + 1, updated_at = now() where user_id = $2 and version = $3::int returning version`, [data, u.id, version]);
      if (!v) throw new Fail(409, 'conflict');
      return json({ version: v.version });
    });
  },
};

export const handler = (db: Db) => async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url), action = url.pathname.split('/').pop() ?? '';
  try {
    const key = `${req.method} ${action}`;
    if (!Object.hasOwn(routes, key)) throw new Fail(404, 'not-found');
    return await routes[key](req, db, url);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status);
    console.error(JSON.stringify({ message: 'api failure', action, error: String(e) }));
    return json({ error: 'server' }, 500);
  }
};
