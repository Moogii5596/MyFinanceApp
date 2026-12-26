import { estimateBalance, iso } from './dates';
import { DEBT_TYPES, type AppState, type Debt, type DebtType, type Payment } from './types';

export const emptyState = (): AppState => ({
  version: 1, onboarded: false, demo: false,
  profile: { income: 0, essentials: 0, extra: 0, strategy: 'snowball', situation: 'ok', rolledOver: false },
  debts: [], payments: [], readLessons: [],
});

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, max = 1e12) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) throw new Error('Тоон утга буруу');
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
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.profile)) throw new Error('Энэ нь Өргүй аппын файл биш байна');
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
  return {
    version: 1, onboarded: raw.onboarded === true, demo: raw.demo === true, debts, payments,
    profile: {
      income: num(p.income), essentials: num(p.essentials), extra: num(p.extra),
      strategy: p.strategy === 'avalanche' ? 'avalanche' : 'snowball',
      situation: p.situation === 'hard' || p.situation === 'late' ? p.situation : 'ok', rolledOver: p.rolledOver === true,
    },
    readLessons: list(raw.readLessons).filter((x): x is string => typeof x === 'string'),
  };
}

export function recordPayment(s: AppState, debtId: string, pay: { id: string; amount: number; date: string; balanceAfter: number; stillOverdue: boolean }): AppState {
  const debt = s.debts.find((d) => d.id === debtId);
  if (!debt) return s;
  return {
    ...s,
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
    debts: s.debts.map((d) => (d.id === debtId ? { ...d, balance: last.balanceBefore, overdue: last.overdueBefore } : d)),
  };
}

export const removeDebt = (s: AppState, id: string): AppState => ({
  ...s, debts: s.debts.filter((d) => d.id !== id), payments: s.payments.filter((p) => p.debtId !== id),
});

/** Зохиомол жишээ. */
export function demoState(today: Date): AppState {
  const createdAt = iso(today); // өнгөрсөн өдрийг хоцролт гэж харуулахгүй
  const d = (id: string, name: string, type: DebtType, startBalance: number, balance: number, monthlyRate: number, minPayment: number, dueDay: number): Debt =>
    ({ id, name, type, balance, startBalance, monthlyRate, minPayment, dueDay, overdue: false, createdAt });
  let s: AppState = {
    ...emptyState(), onboarded: true, demo: true,
    profile: { income: 2_600_000, essentials: 1_450_000, extra: 150_000, strategy: 'snowball', situation: 'hard', rolledOver: true },
    debts: [
      d('demo-1', 'Цалингийн зээл', 'bank', 9_500_000, 9_500_000, 1.5, 390_000, 25),
      d('demo-2', 'Аппын зээл', 'app', 1_200_000, 1_200_000, 4, 180_000, 10),
      d('demo-3', 'Утасны хуваан төлөлт', 'bnpl', 900_000, 900_000, 0, 150_000, 18),
      d('demo-4', 'ББСБ-ын зээл', 'nbfi', 2_400_000, 2_400_000, 3, 210_000, 5),
    ],
  };
  const date = iso(new Date(today.getFullYear(), today.getMonth() - 1, 18));
  for (const [id, amount] of [['demo-1', 390_000], ['demo-2', 180_000], ['demo-3', 150_000], ['demo-4', 210_000]] as const) {
    const debt = s.debts.find((x) => x.id === id)!;
    s = recordPayment(s, id, { id: `pay-${id}`, amount, date, balanceAfter: estimateBalance(debt, s.payments, amount, date), stillOverdue: false });
  }
  return s;
}
