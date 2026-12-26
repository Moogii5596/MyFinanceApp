import { describe, expect, it } from 'vitest';
import { fromIso } from './dates';
import { accountBalance, bills, budgetRows, byCategory, freeMoney, goalPace, monthTotals, openingFor, shiftMonth, totalBalance } from './money';
import { demoState, emptyState, parseState, recordPayment, undoLastPayment } from './state';
import type { AppState, Debt, Tx } from './types';

const today = fromIso('2026-12-10');
const tx = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(), kind: 'expense', amount: 100, date: '2026-12-01', accountId: 'a', categoryId: 'food', note: '', ...o });
const base = (o: Partial<AppState> = {}): AppState => ({ ...emptyState(), accounts: [{ id: 'a', name: 'A', type: 'cash', opening: 10_000 }, { id: 'b', name: 'B', type: 'bank', opening: 0 }], ...o });
const debt: Debt = { id: 'd', name: 'Зээл', type: 'app', balance: 5000, startBalance: 5000, monthlyRate: 0, minPayment: 1000, dueDay: 20, overdue: false, createdAt: '2026-01-01' };

describe('данс', () => {
  const s = base({ txs: [tx({ kind: 'income', amount: 5000, categoryId: 'salary' }), tx({ amount: 2000 }), tx({ kind: 'transfer', amount: 3000, toAccountId: 'b' })] });
  it('орлого, зарлага, шилжүүлэг', () => { expect(accountBalance(s, 'a')).toBe(10_000); expect(accountBalance(s, 'b')).toBe(3000); });
  it('шилжүүлэг нийт мөнгө, орлого зарлагыг өөрчлөхгүй', () => { expect(totalBalance(s)).toBe(13_000); expect(monthTotals(s.txs, '2026-12')).toMatchObject({ income: 5000, expense: 2000, net: 3000 }); });
  it('үлдэгдэл тулгах', () => {
    const opening = openingFor(s, 'a', 7777);
    expect(accountBalance({ ...s, accounts: s.accounts.map((a) => (a.id === 'a' ? { ...a, opening } : a)) }, 'a')).toBe(7777);
  });
});
it('төсөв зөвхөн тухайн сар, босго зөв', () => {
  const s = base({ budgets: { food: 1000, fun: 100, out: 100 }, txs: [tx({ amount: 800 }), tx({ amount: 900, date: '2026-11-30' }), tx({ amount: 101, categoryId: 'fun' })] });
  expect(Object.fromEntries(budgetRows(s, '2026-12').map((r) => [r.category.id, r.state]))).toEqual({ food: 'near', fun: 'over', out: 'ok' });
  expect(byCategory(s.txs, '2026-11')).toEqual({ food: 900 });
});
it('сар шилжих', () => { expect(shiftMonth('2026-12', 1)).toBe('2027-01'); expect(shiftMonth('2026-01', -1)).toBe('2025-12'); });
it('зорилгын сарын дүн', () => {
  const g = { id: 'g', name: 'G', target: 1000, deadline: '2027-02-15', entries: [{ id: 'e', amount: 500, date: '2026-12-01' }, { id: 'f', amount: -100, date: '2026-12-02' }] };
  expect(goalPace(g, today)).toBe(300);
  expect(goalPace({ ...g, deadline: '' }, today)).toBeNull();
  expect(goalPace({ ...g, deadline: '2026-12-01' }, today)).toBeNull();
});
describe('чөлөөтэй мөнгө', () => {
  const rec = { id: 'r', name: 'Байр', kind: 'expense' as const, amount: 2000, categoryId: 'home', accountId: 'a', day: 15, createdAt: '2026-01-01' };
  const s = base({ debts: [debt], recurring: [rec, { ...rec, id: 'p', kind: 'income', amount: 9999, categoryId: 'salary' }], goals: [{ id: 'g', name: 'G', target: 5000, deadline: '', entries: [{ id: 'e', amount: 1500, date: '2026-12-01' }] }] });
  it('үлдэх төлбөр, зорилгыг хасна, ирээгүй орлогыг нэмэхгүй', () => expect(freeMoney(s, today)).toMatchObject({ balance: 10_000, reserved: 1500, toPay: 3000, free: 5500}));
  it('сарын эцэст дараа сарын төлбөрийг мартахгүй', () => expect(freeMoney({ ...s, txs: [tx({ amount: 2000, recurringId: 'r' })] }, fromIso('2026-12-31')).toPay).toBe(3000));
  it('тогтмол төлбөрийг бүртгэхэд давхар хасахгүй', () => {
    const paid = { ...s, txs: [tx({ amount: 2000, categoryId: 'home', recurringId: 'r' })] };
    expect(freeMoney(paid, today)).toMatchObject({ balance: 8000, toPay: 1000, free: 5500 });
    expect(bills(paid, today).find((b) => b.id === 'r')!.date.getMonth()).toBe(0);
  });
  it('өрийн төлбөр данснаас хасагдаж, буцаахад сэргэнэ', () => {
    const p = recordPayment(s, 'd', { id: 'x', amount: 1000, date: '2026-12-10', balanceAfter: 4000, stillOverdue: false, accountId: 'a' });
    expect(freeMoney(p, today)).toMatchObject({ balance: 9000, toPay: 2000, free: 5500 });
    expect(byCategory(p.txs, '2026-12')).toEqual({ debt: 1000 });
    expect(undoLastPayment(p, 'd')).toEqual(s);
  });
});
it('байхгүй данс руу заасан нөөцийг татгалзана', () => {
  const s = demoState(today);
  expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  expect(() => parseState({ ...s, txs: [{ ...s.txs[0], accountId: 'zz' }] })).toThrow();
  expect(() => parseState({ ...s, budgets: { salary: 1 } })).toThrow();
});
it('жишээний дансууд хасах болохгүй', () => {
  for (const d of ['2026-12-01', '2026-12-10', '2027-01-31', '2027-03-04']) { const s = demoState(fromIso(d)); for (const a of s.accounts) expect(accountBalance(s, a.id), `${d} ${a.id}`).toBeGreaterThanOrEqual(0); }
});
