import { estimateBalance, iso } from './dates';
import { defaultCategories, DEBT_CATEGORY } from './money';
import { ACCOUNT_TYPES, DEBT_TYPES, type Account, type AccountType, type AppState, type Category, type Goal, type Recurring, type Tx, type Debt, type DebtType, type Payment } from './types';

export const emptyState = (): AppState => ({
  version: 1, onboarded: false, demo: false,
  profile: { income: 0, essentials: 0, extra: 0, strategy: 'snowball', situation: 'ok', rolledOver: false },
  debts: [], payments: [], readLessons: [],
  accounts: [], categories: defaultCategories(), txs: [], recurring: [], budgets: {}, goals: [],
});

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, max = 1e12) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) throw new Error('Тоон утга буруу');
  return v;
};
const signed = (v: unknown) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e12) throw new Error('Тоон утга буруу');
  return v;
};
const str = (v: unknown, max = 200) => {
  if (typeof v !== 'string' || !v || v.length > max) throw new Error('Текст утга буруу');
  return v;
};
const day = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Огноо буруу');
  return v;
};
const list = (v: unknown) => { if (!Array.isArray(v)) throw new Error('Жагсаалт буруу'); return v; };

/** Хадгалсан эсвэл нөөц файлын өгөгдлийг шалгана. Буруу бол алдаа шиднэ. */
export function parseState(raw: unknown): AppState {
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.profile)) throw new Error('Энэ нь Миний санхүү аппын файл биш байна');
  const p = raw.profile;
  const debts = list(raw.debts).map((d): Debt => {
    if (!isObj(d) || !(String(d.type) in DEBT_TYPES)) throw new Error('Өрийн мэдээлэл буруу');
    const dueDay = num(d.dueDay, 31);
    if (!Number.isInteger(dueDay) || dueDay < 1) throw new Error('Төлөх өдөр буруу');
    return {
      id: str(d.id), name: str(d.name), type: d.type as DebtType, balance: num(d.balance), startBalance: num(d.startBalance),
      monthlyRate: num(d.monthlyRate, 100), minPayment: num(d.minPayment), dueDay, overdue: d.overdue === true, createdAt: day(d.createdAt),
    };
  });
  const ids = new Set(debts.map((d) => d.id));
  if (ids.size !== debts.length) throw new Error('Өр давхардсан байна');
  const payments = list(raw.payments).map((x): Payment => {
    if (!isObj(x) || !ids.has(String(x.debtId))) throw new Error('Төлбөрийн мэдээлэл буруу');
    return {
      id: str(x.id), debtId: str(x.debtId), amount: num(x.amount), date: day(x.date),
      balanceBefore: num(x.balanceBefore), balanceAfter: num(x.balanceAfter), overdueBefore: x.overdueBefore === true,
    };
  });
  const objs = (v: unknown) => list(v).map((x) => { if (!isObj(x)) throw new Error('Бичлэг буруу'); return x; });
  const unique = <T extends { id: string }>(xs: T[]) => { if (new Set(xs.map((x) => x.id)).size !== xs.length) throw new Error('Бичлэг давхардсан'); return xs; };
  const note = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
  const flow = (v: unknown) => { if (v !== 'income' && v !== 'expense') throw new Error('Төрөл буруу'); return v; };
  const accounts = unique(objs(raw.accounts).map((a): Account => {
    if (!Object.hasOwn(ACCOUNT_TYPES, String(a.type))) throw new Error('Данс буруу');
    return { id: str(a.id), name: str(a.name), type: a.type as AccountType, opening: signed(a.opening) };
  }));
  const categories = unique(objs(raw.categories).map((c): Category => ({ id: str(c.id), name: str(c.name), kind: flow(c.kind) })));
  if (!categories.some((c) => c.id === DEBT_CATEGORY)) throw new Error('Ангилал дутуу');
  const account = (v: unknown) => { const id = str(v); if (!accounts.some((a) => a.id === id)) throw new Error('Данс олдсонгүй'); return id; };
  const category = (v: unknown, kind: string) => { const id = str(v); if (!categories.some((c) => c.id === id && c.kind === kind)) throw new Error('Ангилал олдсонгүй'); return id; };
  const txs = unique(objs(raw.txs).map((t): Tx => {
    const base = { id: str(t.id), amount: num(t.amount), date: day(t.date), accountId: account(t.accountId), note: note(t.note) };
    if (t.kind === 'transfer') return { ...base, kind: 'transfer', toAccountId: account(t.toAccountId) };
    const kind = flow(t.kind);
    return { ...base, kind, categoryId: category(t.categoryId, kind), ...(typeof t.paymentId === 'string' && { paymentId: t.paymentId }), ...(typeof t.recurringId === 'string' && { recurringId: t.recurringId }) };
  }));
  const recurring = unique(objs(raw.recurring).map((r): Recurring => {
    const d = num(r.day, 31), kind = flow(r.kind);
    if (!Number.isInteger(d) || d < 1) throw new Error('Өдөр буруу');
    return { id: str(r.id), name: str(r.name), kind, amount: num(r.amount), categoryId: category(r.categoryId, kind), accountId: account(r.accountId), day: d, createdAt: day(r.createdAt) };
  }));
  if (!isObj(raw.budgets)) throw new Error('Төсөв буруу');
  const budgets = Object.fromEntries(Object.entries(raw.budgets).map(([k, v]) => [category(k, 'expense'), num(v)]));
  const goals = unique(objs(raw.goals).map((g): Goal => ({
    id: str(g.id), name: str(g.name), target: num(g.target), deadline: g.deadline === '' ? '' : day(g.deadline),
    entries: objs(g.entries).map((e) => ({ id: str(e.id), amount: signed(e.amount), date: day(e.date) })),
  })));
  return {
    accounts, categories, txs, recurring, budgets, goals,
    version: 1, onboarded: raw.onboarded === true, demo: raw.demo === true, debts, payments,
    profile: {
      income: num(p.income), essentials: num(p.essentials), extra: num(p.extra),
      strategy: p.strategy === 'avalanche' ? 'avalanche' : 'snowball',
      situation: p.situation === 'hard' || p.situation === 'late' ? p.situation : 'ok', rolledOver: p.rolledOver === true,
    },
    readLessons: list(raw.readLessons).filter((x): x is string => typeof x === 'string'),
  };
}

export function recordPayment(s: AppState, debtId: string, pay: { id: string; amount: number; date: string; balanceAfter: number; stillOverdue: boolean; accountId?: string }): AppState {
  const debt = s.debts.find((d) => d.id === debtId);
  if (!debt) return s;
  return {
    ...s,
    // Данснаас төлсөн бол зарлага болж бүртгэгдэнэ.
    txs: pay.accountId ? [...s.txs, { id: `tx-${pay.id}`, kind: 'expense', amount: pay.amount, date: pay.date, accountId: pay.accountId, categoryId: DEBT_CATEGORY, note: debt.name, paymentId: pay.id }] : s.txs,
    debts: s.debts.map((d) => (d.id === debtId ? { ...d, balance: pay.balanceAfter, overdue: pay.balanceAfter > 0 && pay.stillOverdue } : d)),
    payments: [...s.payments, { id: pay.id, debtId, amount: pay.amount, date: pay.date, balanceBefore: debt.balance, balanceAfter: pay.balanceAfter, overdueBefore: debt.overdue }],
  };
}

/** Зөвхөн тухайн өрийн хамгийн сүүлийн төлбөрийг буцаана. */
export function undoLastPayment(s: AppState, debtId: string): AppState {
  const last = s.payments.findLast((p) => p.debtId === debtId);
  if (!last) return s;
  return {
    ...s,
    payments: s.payments.filter((p) => p !== last),
    txs: s.txs.filter((t) => t.paymentId !== last.id),
    debts: s.debts.map((d) => (d.id === debtId ? { ...d, balance: Math.max(0, d.balance + last.balanceBefore - last.balanceAfter), overdue: last.overdueBefore } : d)),
  };
}

export const removeDebt = (s: AppState, id: string): AppState => ({
  ...s, debts: s.debts.filter((d) => d.id !== id), payments: s.payments.filter((p) => p.debtId !== id),
});

/** Зохиомол жишээ: 4 сарын гүйлгээтэй өрх. */
export function demoState(today: Date): AppState {
  const createdAt = iso(today); // өнгөрсөн өдрийг хоцролт гэж харуулахгүй
  const d = (id: string, name: string, type: DebtType, balance: number, monthlyRate: number, minPayment: number, dueDay: number): Debt =>
    ({ id, name, type, balance, startBalance: balance, monthlyRate, minPayment, dueDay, overdue: false, createdAt });
  let s: AppState = {
    ...emptyState(), onboarded: true, demo: true,
    profile: { income: 2_600_000, essentials: 1_450_000, extra: 150_000, strategy: 'snowball', situation: 'ok', rolledOver: false },
    accounts: [{ id: 'cash', name: 'Бэлэн мөнгө', type: 'cash', opening: 480_000 }, { id: 'bank', name: 'Цалингийн карт', type: 'bank', opening: 1_350_000 }, { id: 'save', name: 'Хадгаламж', type: 'savings', opening: 900_000 }],
    budgets: { food: 550_000, out: 160_000, transport: 180_000, home: 350_000, fun: 90_000 },
    recurring: [
      { id: 'r-pay', name: 'Цалин', kind: 'income', amount: 2_600_000, categoryId: 'salary', accountId: 'bank', day: 5, createdAt },
      { id: 'r-home', name: 'Байрны төлбөр', kind: 'expense', amount: 320_000, categoryId: 'home', accountId: 'bank', day: 8, createdAt },
    ],
    goals: [
      { id: 'g1', name: 'Нөөц мөнгө', target: 1_500_000, deadline: '', entries: [{ id: 'e1', amount: 600_000, date: createdAt }] },
      { id: 'g2', name: 'Зуны аялал', target: 1_200_000, deadline: iso(new Date(today.getFullYear(), today.getMonth() + 7, 1)), entries: [{ id: 'e2', amount: 300_000, date: createdAt }] },
    ],
    debts: [
      d('demo-1', 'Цалингийн зээл', 'bank', 4_500_000, 1.5, 390_000, 25),
      d('demo-2', 'Аппын зээл', 'app', 1_200_000, 4, 180_000, 10),
      d('demo-3', 'Утасны хуваан төлөлт', 'bnpl', 900_000, 0, 150_000, 18),
    ],
  };
  const plan: [number, string, number, string, string][] = [
    [5, 'salary', 2_600_000, 'bank', 'Цалин'], [2, 'food', 118_000, 'bank', 'Долоо хоногийн хүнс'], [4, 'transport', 45_000, 'bank', ''], [6, 'out', 38_000, 'cash', 'Өдрийн хоол'],
    [8, 'home', 320_000, 'bank', 'Байрны төлбөр'], [9, 'food', 126_000, 'bank', ''], [12, 'phone', 55_000, 'bank', 'Утас, интернэт'], [14, 'fun', 42_000, 'bank', 'Кино'],
    [16, 'food', 131_000, 'bank', ''], [17, 'transport', 60_000, 'bank', ''], [20, 'out', 64_000, 'bank', ''], [21, 'kids', 110_000, 'bank', 'Дугуйлан'], [23, 'food', 122_000, 'bank', ''], [24, 'health', 48_000, 'cash', 'Эмийн сан'],
  ];
  for (let back = 3; back >= 0; back--) for (const [i, [dd, categoryId, amount, accountId, text]] of plan.entries()) {
    const date = iso(new Date(today.getFullYear(), today.getMonth() - back, dd));
    if (date > createdAt) continue;
    const kind = categoryId === 'salary' ? 'income' : 'expense';
    const recurringId = kind === 'income' ? 'r-pay' : categoryId === 'home' ? 'r-home' : undefined;
    const vary = kind === 'income' || recurringId ? 1 : 1 + ((i * 7 + back * 5) % 9 - 4) / 25;
    s.txs.push({ id: `t${back}-${i}`, kind, amount: Math.round((amount * vary) / 1000) * 1000, date, accountId, categoryId, note: text, ...(recurringId && { recurringId }) });
  }
  for (let back = 3; back >= 1; back--) for (const debt of s.debts) {
    const date = iso(new Date(today.getFullYear(), today.getMonth() - back, debt.dueDay));
    s = recordPayment(s, debt.id, { id: `p${back}-${debt.id}`, amount: debt.minPayment, date, balanceAfter: estimateBalance(debt, s.payments, debt.minPayment, date), stillOverdue: false, accountId: 'bank' });
  }
  return s;
}
