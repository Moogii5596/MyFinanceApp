import type { Debt, Strategy } from './types';

export const MAX_MONTHS = 600;

export interface Payoff { debtId: string; name: string; month: number }
export interface Simulation {
  /** Бүх өр хугацаандаа дуусах эсэх */
  feasible: boolean;
  months: number;
  totalInterest: number;
  totalPaid: number;
  /** 0-р сараас эхэлсэн нийт үлдэгдэл */
  timeline: number[];
  payoffs: Payoff[];
}

export const activeDebts = (debts: Debt[]) => debts.filter((d) => d.balance > 0);

/** Тухайн сард заавал төлөх дүн. Сүүлийн төлбөр үлдэгдэл + хүүгээс хэтрэхгүй. */
export function dueAmount(d: Debt): number {
  return Math.min(d.minPayment, d.balance + monthInterest(d.balance, d.monthlyRate));
}
export const monthInterest = (balance: number, rate: number) => Math.round((balance * rate) / 100);
export const totalMin = (debts: Debt[]) => activeDebts(debts).reduce((s, d) => s + dueAmount(d), 0);

/** Илүү мөнгөө чиглүүлэх дараалал. Хугацаа хэтэрсэн өр үргэлж түрүүнд. */
export function payoffOrder(debts: Debt[], strategy: Strategy): Debt[] {
  return [...activeDebts(debts)].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    const bySize = a.balance - b.balance;
    const byRate = b.monthlyRate - a.monthlyRate;
    return strategy === 'snowball' ? bySize || byRate : byRate || bySize;
  });
}

/**
 * Сар бүр: хүү нэмэгдэнэ → заавал төлөх дүнг төлнө → үлдсэн мөнгийг дарааллын эхний өрд төлнө.
 * rollover: дууссан өрийн төлбөрийг дараагийн өрд шилжүүлэх.
 */
export function simulate(
  debts: Debt[],
  { extra = 0, strategy = 'avalanche', rollover = true }: { extra?: number; strategy?: Strategy; rollover?: boolean } = {},
): Simulation {
  const rows = payoffOrder(debts, strategy).map((d) => ({ d, bal: d.balance }));
  const budget = rows.reduce((s, r) => s + dueAmount(r.d), 0) + Math.max(0, extra);
  const sum = () => rows.reduce((s, r) => s + r.bal, 0);
  const out: Simulation = { feasible: true, months: 0, totalInterest: 0, totalPaid: 0, timeline: [sum()], payoffs: [] };

  while (rows.some((r) => r.bal > 0)) {
    if (out.months >= MAX_MONTHS) { out.feasible = false; break; }
    out.months++;
    const open = rows.filter((r) => r.bal > 0);
    let left = budget;
    for (const r of open) {
      const i = monthInterest(r.bal, r.d.monthlyRate);
      r.bal += i;
      out.totalInterest += i;
    }
    for (const r of open) {
      const p = Math.min(r.d.minPayment, r.bal, left);
      r.bal -= p; left -= p; out.totalPaid += p;
    }
    if (rollover) {
      for (const r of open) {
        const p = Math.min(left, r.bal);
        r.bal -= p; left -= p; out.totalPaid += p;
      }
    }
    for (const r of open) if (r.bal === 0) out.payoffs.push({ debtId: r.d.id, name: r.d.name, month: out.months });
    out.timeline.push(sum());
  }
  return out;
}

/** Өрийг бүрэн дуусгах хамгийн бага нэмэлт дүн (step-ээр бөөрөнхийлсөн), эсвэл null. */
export function minimalExtra(debts: Debt[], strategy: Strategy, max: number, step = 1000): number | null {
  if (simulate(debts, { extra: 0, strategy }).feasible) return 0;
  if (!simulate(debts, { extra: max, strategy }).feasible) return null;
  let lo = 0, hi = Math.ceil(max / step);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (simulate(debts, { extra: mid * step, strategy }).feasible) hi = mid; else lo = mid;
  }
  return Math.min(hi * step, max);
}
