import { describe, expect, it } from 'vitest';
import { mergeStates } from './merge';
import { demoState, recordPayment, undoLastPayment } from './state';
import type { AppState, Tx } from './types';
import { cleanCode, derive, newKey, newRecoveryCode, open, openText, seal, sealText, toB64 } from './vault';

const base = demoState(new Date(2026, 11, 20));
const tx = (id: string, o: Partial<Tx> = {}): Tx => ({ id, kind: 'expense', amount: 1000, date: '2026-12-20', accountId: base.accounts[0].id, categoryId: base.categories.find((c) => c.kind === 'expense')!.id, note: '', ...o });
const add = (s: AppState, t: Tx): AppState => ({ ...s, txs: [...s.txs, t] });

describe('хоёр төхөөрөмжийн нэгтгэл', () => {
  it('хоёр талын шинэ гүйлгээ хоёулаа үлдэнэ', () => {
    const m = mergeStates(base, add(base, tx('a')), add(base, tx('b')));
    expect(m.txs.length).toBe(base.txs.length + 2);
  });
  it('нэг талын засвар, нөгөө талын устгал хадгалагдана', () => {
    const [x, y] = base.txs;
    const mine = { ...base, txs: base.txs.map((t) => (t.id === x.id ? { ...t, amount: 77 } : t)) }, theirs = { ...base, txs: base.txs.filter((t) => t.id !== y.id) };
    const m = mergeStates(base, mine, theirs);
    expect(m.txs.find((t) => t.id === x.id)?.amount).toBe(77);
    expect(m.txs.some((t) => t.id === y.id)).toBe(false);
  });
  it('хоёр төлбөр хоёулаа өрөөс хасагдаж, буцаалт зөв', () => {
    const d = base.debts[0], pay = (id: string, n: number) => recordPayment(base, d.id, { id, amount: n, date: '2026-12-20', balanceAfter: d.balance - n, stillOverdue: false });
    const m = mergeStates(base, pay('p1', 1000), pay('p2', 3000));
    const bal = (s: AppState) => s.debts.find((x) => x.id === d.id)!.balance;
    expect(bal(m)).toBeCloseTo(d.balance - 4000);
    expect(bal(undoLastPayment(undoLastPayment(m, d.id), d.id))).toBeCloseTo(d.balance);
  });
  it('нөгөө тал устгасан дансыг ашигласан бол буцааж нэмнэ', () => {
    const extra = { id: 'new', name: 'Шинэ', type: 'bank' as const, opening: 0 }, b = { ...base, accounts: [...base.accounts, extra] };
    expect(mergeStates(b, add(b, tx('a', { accountId: 'new' })), base).accounts.some((a) => a.id === 'new')).toBe(true);
  });
  it('төсөв түлхүүр бүрээрээ нэгдэнэ', () => {
    const [a, b] = Object.keys(base.budgets);
    const m = mergeStates(base, { ...base, budgets: { ...base.budgets, [a]: 1 } }, { ...base, budgets: { ...base.budgets, [b]: 2 } });
    expect([m.budgets[a], m.budgets[b]]).toEqual([1, 2]);
  });
});

describe('шифрлэлт', () => {
  it('нууц үг, сэргээх код хоёр ижил түлхүүрийг тайлна', async () => {
    const key = newKey(), code = newRecoveryCode();
    const [p, r, wrong] = await Promise.all([derive('Болд', 'урт нууц үг'), derive('болд', cleanCode(code)), derive('болд', 'буруу')]);
    expect(p.auth).not.toBe(toB64(p.wrap));
    expect(toB64(await open(p.wrap, await seal(p.wrap, key)))).toBe(toB64(key));
    expect(toB64(await open((await derive(' болд ', code.toLowerCase().replace(/-/g, ' ').toUpperCase().replace(/ /g, ''))).wrap, await seal(r.wrap, key)))).toBe(toB64(key));
    await expect(open(wrong.wrap, await seal(p.wrap, key))).rejects.toThrow();
  });
  it('мэдээлэл бүрэн сэргэнэ', async () => {
    const key = newKey(), text = JSON.stringify(base), sealed = await sealText(key, text);
    expect(sealed.length).toBeLessThan(text.length);
    expect(await openText(key, sealed)).toBe(text);
  });
});
