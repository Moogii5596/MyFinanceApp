// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker from './index';

const O = 'https://app.test', k = (c: string) => c.repeat(43) + '=', sealed = 'A'.repeat(80);
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>, env: Env, allowed = true;
beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ persist: false });
  env = { ...proxy.env, AUTH_LIMIT: { limit: async () => ({ success: allowed }) } } as Env;
  const sql = readFileSync('migrations/0001_init.sql', 'utf8').replace(/--.*$/gm, '');
  await env.DB.batch(sql.split(';').filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
}, 30_000);
afterAll(() => proxy?.dispose());

async function call(method: string, path: string, body?: unknown, cookie = '', origin = O) {
  const text = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  const headers = new Headers({ Origin: origin, Cookie: cookie });
  if (text !== undefined) headers.set('Content-Length', String(text.length));
  const res = await worker.fetch!(new Request(`${O}/api/${path}`, { method, body: text, headers }) as never, env, {} as never);
  return { status: res.status, body: await res.json() as Record<string, unknown>, cookie: res.headers.get('Set-Cookie')?.split(';')[0] ?? '', raw: res.headers.get('Set-Cookie') ?? '' };
}
const signup = (name: string, c = 'a') => call('POST', 'signup', { name, auth: k(c), recovery: k('r'), keyPassword: sealed, keyRecovery: sealed, data: 'AAAA' });

describe('api', () => {
  it('бүртгүүлэх, нэвтрэх, хадгалах, зөрчил', async () => {
    const a = await signup('bold');
    expect(a.status).toBe(201);
    expect(a.raw).toMatch(/HttpOnly; Secure; SameSite=Strict/);
    expect((await signup('bold')).status).toBe(409);
    expect((await call('POST', 'login', { name: 'bold', auth: k('x') })).status).toBe(403);
    const b = await call('POST', 'login', { name: 'bold', auth: k('a') });
    expect(b.body.key).toBe(sealed);
    expect((await call('PUT', 'vault?version=1', 'BBBB', a.cookie)).body.version).toBe(2);
    expect((await call('PUT', 'vault?version=1', 'CCCC', b.cookie)).status).toBe(409);
    expect((await call('GET', 'vault?since=1', undefined, b.cookie)).body).toEqual({ version: 2, data: 'BBBB' });
    expect((await call('GET', 'vault?since=2', undefined, b.cookie)).body.data).toBeNull();
  });
  it('хэрэглэгч бүр зөвхөн өөрийнхөө мэдээллийг харна', async () => {
    const a = await signup('user-a'), b = await signup('user-b');
    await call('PUT', 'vault?version=1', 'SECR', a.cookie);
    expect((await call('GET', 'vault', undefined, b.cookie)).body.data).toBe('AAAA');
    for (const c of ['', '__Host-session=' + 'z'.repeat(43)]) { expect((await call('GET', 'vault', undefined, c)).status).toBe(401); expect((await call('PUT', 'vault?version=1', 'AAAA', c)).status).toBe(401); }
  });
  it('нууц үг солиход бусад төхөөрөмж гарна', async () => {
    const a = await signup('saraa'), b = await call('POST', 'login', { name: 'saraa', auth: k('a') });
    expect((await call('POST', 'password', { auth: k('x'), newAuth: k('n'), keyPassword: sealed }, a.cookie)).status).toBe(403);
    expect((await call('POST', 'password', { auth: k('a'), newAuth: k('n'), keyPassword: sealed }, a.cookie)).status).toBe(200);
    expect((await call('GET', 'vault', undefined, a.cookie)).status).toBe(200);
    expect((await call('GET', 'vault', undefined, b.cookie)).status).toBe(401);
    expect((await call('POST', 'login', { name: 'saraa', auth: k('a') })).status).toBe(403);
  });
  it('сэргээх код', async () => {
    const a = await signup('dorj');
    expect((await call('POST', 'recover', { name: 'dorj', recovery: k('x') })).status).toBe(403);
    expect((await call('POST', 'reset', { name: 'dorj', recovery: k('x'), auth: k('n'), keyPassword: sealed })).status).toBe(403);
    expect((await call('POST', 'recover', { name: 'dorj', recovery: k('r') })).body.key).toBe(sealed);
    expect((await call('POST', 'reset', { name: 'dorj', recovery: k('r'), auth: k('n'), keyPassword: sealed })).status).toBe(200);
    expect((await call('GET', 'vault', undefined, a.cookie)).status).toBe(401);
  });
  it('гарах, устгах', async () => {
    const a = await signup('gone'), b = await call('POST', 'login', { name: 'gone', auth: k('a') });
    await call('POST', 'logout', '', b.cookie);
    expect((await call('GET', 'vault', undefined, b.cookie)).status).toBe(401);
    expect((await call('POST', 'delete', { auth: k('x') }, a.cookie)).status).toBe(403);
    expect((await call('POST', 'delete', { auth: k('a') }, a.cookie)).status).toBe(200);
    expect((await signup('gone')).status).toBe(201);
  });
  it('буруу хүсэлт, өөр сайт, хэт олон оролдлого', async () => {
    expect((await call('POST', 'login', '{')).status).toBe(400);
    expect((await call('POST', 'login', 'null')).status).toBe(400);
    expect((await signup('a b')).status).toBe(400);
    expect((await call('PUT', 'vault?version=1', 'A'.repeat(1_500_001))).status).toBe(413);
    expect((await call('POST', 'login', { name: 'bold', auth: k('a') }, '', 'https://evil.test')).status).toBe(403);
    allowed = false; expect((await call('POST', 'login', { name: 'bold', auth: k('a') })).status).toBe(429); allowed = true;
    expect((await call('GET', 'nope')).status).toBe(404);
  });
});
