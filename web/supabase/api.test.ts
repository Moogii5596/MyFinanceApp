import { beforeAll, describe, expect, it } from 'vitest';
import { handler } from './functions/minii_sankhuu_api/handler';
import { testDb } from './testdb';

const k = (c: string) => c.repeat(43) + '=', sealed = 'A'.repeat(80);
let t: Awaited<ReturnType<typeof testDb>>, handle: ReturnType<typeof handler>;
beforeAll(async () => { t = await testDb(); handle = handler(t.db); }, 30_000);

let ip = 0;
async function call(method: string, path: string, body?: unknown, token = '', from = `10.0.0.${ip++}`) {
  const res = await handle(new Request(`https://x.test/minii_sankhuu_api/${path}`, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-forwarded-for': from, ...(token && { Authorization: `Bearer ${token}` }) } }));
  const data = await res.json() as Record<string, unknown>;
  return { status: res.status, body: data, token: String(data.token ?? '') };
}
const signup = (name: string, from?: string) => call('POST', 'signup', { name, auth: k('a'), recovery: k('r'), keyPassword: sealed, keyRecovery: sealed, data: 'AAAA' }, '', from);

describe('api', () => {
  it('бүртгүүлэх, нэвтрэх, хадгалах, зөрчил', async () => {
    const a = await signup('bold');
    expect(a.status).toBe(201);
    expect((await signup('bold')).status).toBe(409);
    expect((await call('POST', 'login', { name: 'bold', auth: k('x') })).status).toBe(403);
    const b = await call('POST', 'login', { name: 'bold', auth: k('a') });
    expect(b.body.key).toBe(sealed);
    expect((await call('PUT', 'vault?version=1', 'BBBB', a.token)).body.version).toBe(2);
    expect((await call('PUT', 'vault?version=1', 'CCCC', b.token)).status).toBe(409);
    expect((await call('GET', 'vault?since=1', undefined, b.token)).body).toEqual({ version: 2, data: 'BBBB' });
    expect((await call('GET', 'vault?since=2', undefined, b.token)).body.data).toBeNull();
  });
  it('хэрэглэгч бүр зөвхөн өөрийнхөө мэдээллийг харна', async () => {
    const a = await signup('user-a'), b = await signup('user-b');
    await call('PUT', 'vault?version=1', 'SECR', a.token);
    expect((await call('GET', 'vault', undefined, b.token)).body.data).toBe('AAAA');
    for (const c of ['', k('z')]) { expect((await call('GET', 'vault', undefined, c)).status).toBe(401); expect((await call('PUT', 'vault?version=1', 'AAAA', c)).status).toBe(401); }
  });
  it('нууц үг солиход бусад төхөөрөмж гарна', async () => {
    const a = await signup('saraa'), b = await call('POST', 'login', { name: 'saraa', auth: k('a') });
    expect((await call('POST', 'password', { auth: k('x'), newAuth: k('n'), keyPassword: sealed }, a.token)).status).toBe(403);
    expect((await call('POST', 'password', { auth: k('a'), newAuth: k('n'), keyPassword: sealed }, a.token)).status).toBe(200);
    expect((await call('GET', 'vault', undefined, a.token)).status).toBe(200);
    expect((await call('GET', 'vault', undefined, b.token)).status).toBe(401);
    expect((await call('POST', 'login', { name: 'saraa', auth: k('a') })).status).toBe(403);
  });
  it('сэргээх код', async () => {
    const a = await signup('dorj');
    expect((await call('POST', 'recover', { name: 'dorj', recovery: k('x') })).status).toBe(403);
    expect((await call('POST', 'reset', { name: 'dorj', recovery: k('x'), auth: k('n'), keyPassword: sealed })).status).toBe(403);
    expect((await call('POST', 'recover', { name: 'dorj', recovery: k('r') })).body.key).toBe(sealed);
    expect((await call('POST', 'reset', { name: 'dorj', recovery: k('r'), auth: k('n'), keyPassword: sealed })).status).toBe(200);
    expect((await call('GET', 'vault', undefined, a.token)).status).toBe(401);
  });
  it('гарах, устгах', async () => {
    const a = await signup('gone'), b = await call('POST', 'login', { name: 'gone', auth: k('a') });
    await call('POST', 'logout', '', b.token);
    expect((await call('GET', 'vault', undefined, b.token)).status).toBe(401);
    expect((await call('POST', 'delete', { auth: k('x') }, a.token)).status).toBe(403);
    expect((await call('POST', 'delete', { auth: k('a') }, a.token)).status).toBe(200);
    expect((await t.pg.query(`select 1 from minii_sankhuu.vaults v left join minii_sankhuu.users u on u.id = v.user_id where u.id is null`)).rows).toEqual([]);
    expect((await signup('gone')).status).toBe(201);
  });
  it('буруу хүсэлт', async () => {
    for (const b of ['{', 'null']) expect((await call('POST', 'login', b)).status).toBe(400);
    expect((await signup('a b')).status).toBe(400);
    expect((await call('PUT', 'vault?version=1', 'A'.repeat(1_000_001), k('z'))).status).toBe(413);
    expect((await call('GET', 'constructor')).status).toBe(404);
  });
  it('олон оролдлогыг хаана, буруу оролдлого ч тоологдоно', async () => {
    await signup('target');
    const codes: number[] = [];
    for (let i = 0; i < 17; i++) codes.push((await call('POST', 'login', { name: 'target', auth: k('x') })).status);
    expect(codes.filter((c) => c === 403).length).toBe(15);
    expect(codes.at(-1)).toBe(429);
    const many: number[] = [];
    for (let i = 0; i < 11; i++) many.push((await signup(`spam${i}`, '9.9.9.9')).status);
    expect(many.at(-1)).toBe(429);
  });
  it('функцийн эрх бусад схемд хүрэхгүй', async () => {
    await t.pg.exec('create table public.other (x int)');
    await expect(t.db((q) => q('select * from public.other'))).rejects.toThrow(/permission denied/);
  });
});
