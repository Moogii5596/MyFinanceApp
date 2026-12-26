import { daysBetween, fromIso, iso, nextDate, upcoming } from './dates';
import { dueAmount } from './engine';
import type { AppState, Category, Debt, Goal, Recurring, Tx } from './types';

export const DEBT_CATEGORY = 'debt';
export const defaultCategories = (): Category[] => [
  ...([['food', 'Хүнс'], ['out', 'Гадуур хооллолт'], ['home', 'Байр, дулаан, цахилгаан'], ['transport', 'Унаа'], ['phone', 'Утас, интернэт'], ['kids', 'Хүүхэд, сургалт'],
    ['health', 'Эрүүл мэнд'], ['clothes', 'Хувцас'], ['fun', 'Зугаа'], ['gifts', 'Бэлэг, найр'], [DEBT_CATEGORY, 'Зээлийн төлбөр'], ['other', 'Бусад зарлага']] as const).map(([id, name]) => ({ id, name, kind: 'expense' as const })),
  ...([['salary', 'Цалин'], ['side', 'Нэмэлт орлого'], ['benefit', 'Тэтгэмж, тэтгэвэр'], ['other-in', 'Бусад орлого']] as const).map(([id, name]) => ({ id, name, kind: 'income' as const })),
];

export const monthOf = (d: Date) => iso(d).slice(0, 7);
export function shiftMonth(month: string, by: number): string { const d = fromIso(`${month}-01`); return monthOf(new Date(d.getFullYear(), d.getMonth() + by, 1)); }

export function accountBalance(s: Pick<AppState, 'accounts' | 'txs'>, id: string): number {
  let sum = s.accounts.find((a) => a.id === id)?.opening ?? 0;
  for (const t of s.txs) {
    if (t.accountId === id) sum += t.kind === 'income' ? t.amount : -t.amount;
    if (t.kind === 'transfer' && t.toAccountId === id) sum += t.amount;
  }
  return sum;
}
export const totalBalance = (s: Pick<AppState, 'accounts' | 'txs'>) => s.accounts.reduce((n, a) => n + accountBalance(s, a.id), 0);

/** Дансны одоогийн үлдэгдлийг тулгахад эхний үлдэгдлийг засна. */
export const openingFor = (s: Pick<AppState, 'accounts' | 'txs'>, id: string, actual: number) =>
  (s.accounts.find((a) => a.id === id)?.opening ?? 0) + actual - accountBalance(s, id);

export function monthTotals(txs: Tx[], month: string) {
  let income = 0, expense = 0;
  for (const t of txs) if (t.date.startsWith(month)) { if (t.kind === 'income') income += t.amount; else if (t.kind === 'expense') expense += t.amount; }
  return { month, income, expense, net: income - expense };
}
export function byCategory(txs: Tx[], month: string, kind: 'income' | 'expense' = 'expense'): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of txs) if (t.kind === kind && t.categoryId && t.date.startsWith(month)) out[t.categoryId] = (out[t.categoryId] ?? 0) + t.amount;
  return out;
}

export interface BudgetRow { category: Category; limit: number; spent: number; left: number; state: 'ok' | 'near' | 'over' }
export function budgetRows(s: Pick<AppState, 'budgets' | 'categories' | 'txs'>, month: string): BudgetRow[] {
  const spent = byCategory(s.txs, month);
  return s.categories.filter((c) => s.budgets[c.id] > 0).map((category) => {
    const limit = s.budgets[category.id], used = spent[category.id] ?? 0;
    return { category, limit, spent: used, left: limit - used, state: used > limit ? 'over' as const : used >= limit * 0.8 ? 'near' as const : 'ok' as const };
  });
}

export const goalSaved = (g: Goal) => g.entries.reduce((n, e) => n + e.amount, 0);
/** Хугацаандаа хүрэхийн тулд сард хийх дүн. Хугацаагүй, дууссан, эсвэл өнгөрсөн бол null. */
export function goalPace(g: Goal, today: Date): number | null {
  const left = g.target - goalSaved(g);
  if (left <= 0 || !g.deadline || g.deadline <= iso(today)) return null;
  const end = fromIso(g.deadline);
  const months = Math.max(1, (end.getFullYear() - today.getFullYear()) * 12 + end.getMonth() - today.getMonth());
  return Math.ceil(left / months);
}

export interface Bill { id: string; name: string; day: number; date: Date; days: number; amount: number; kind: 'income' | 'expense'; debt?: Debt; recurring?: Recurring }
/** Өрийн төлбөр болон тогтмол орлого, зарлага нэг жагсаалтад. */
export function bills(s: Pick<AppState, 'debts' | 'payments' | 'recurring' | 'txs'>, today: Date): Bill[] {
  const month = monthOf(today);
  return [
    ...upcoming(s.debts, s.payments, today).map(({ debt, date, days }): Bill => ({ id: debt.id, name: debt.name, day: debt.dueDay, date, days, amount: dueAmount(debt), kind: 'expense', debt })),
    ...s.recurring.map((r): Bill => {
      const date = nextDate(r.day, r.createdAt, s.txs.some((t) => t.recurringId === r.id && t.date.startsWith(month)), today);
      return { id: r.id, name: r.name, day: r.day, date, days: daysBetween(today, date), amount: r.amount, kind: r.kind, recurring: r };
    }),
  ].sort((a, b) => a.days - b.days);
}

export const HORIZON_DAYS = 30;
/**
 * Чөлөөтэй мөнгө = дансны үлдэгдэл − зорилгод тусгаарласан − дараагийн 30 хоногт төлөх. Ирээгүй орлогыг тооцохгүй.
 * Сарын эцсээр хязгаарлавал сүүлийн өдрүүдэд хэт том дүн гарч, дараа сарын төлбөрийг мартуулна.
 */
export function freeMoney(s: AppState, today: Date) {
  const balance = totalBalance(s);
  const reserved = s.goals.reduce((n, g) => n + Math.max(0, goalSaved(g)), 0);
  const toPay = bills(s, today).filter((b) => b.kind === 'expense' && b.days <= HORIZON_DAYS).reduce((n, b) => n + b.amount, 0);
  const free = balance - reserved - toPay;
  return { balance, reserved, toPay, free, perDay: Math.max(0, Math.floor(free / HORIZON_DAYS / 100) * 100) };
}
export const categoryUsed = (s: AppState, id: string) => id === DEBT_CATEGORY || s.txs.some((t) => t.categoryId === id) || s.recurring.some((r) => r.categoryId === id);
export const accountUsed = (s: AppState, id: string) => s.txs.some((t) => t.accountId === id || t.toAccountId === id) || s.recurring.some((r) => r.accountId === id);
