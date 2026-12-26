import { simulate, totalMin } from './engine';
import type { Debt, Strategy } from './types';

export interface LoanInput { amount: number; months: number; monthlyRate: number; feePercent: number }
export interface LoanCost {
  received: number; fee: number; payment: number; totalRepay: number; cost: number;
  /** Гарт авсан дүнд тооцсон бодит сарын хүү, % */
  effectiveMonthly: number;
}

/** Тэнцүү төлбөрт зээл. Шимтгэлийг олгох үед суутгана гэж үзнэ. */
export function loanCost({ amount, months, monthlyRate, feePercent }: LoanInput): LoanCost | null {
  if (!(amount > 0) || !Number.isInteger(months) || months < 1 || monthlyRate < 0 || feePercent < 0 || feePercent >= 100) return null;
  const r = monthlyRate / 100;
  // Бутархай тооны алдаанаас болж 1₮ илүү гарахаас сэргийлнэ.
  const payment = Math.ceil((r === 0 ? amount / months : (amount * r) / (1 - (1 + r) ** -months)) - 1e-6);
  const fee = Math.round((amount * feePercent) / 100);
  const received = amount - fee;
  if (received <= 0) return null;
  const totalRepay = payment * months;
  return { received, fee, payment, totalRepay, cost: totalRepay - received, effectiveMonthly: irr(received, payment, months) * 100 };
}

function irr(received: number, payment: number, months: number): number {
  const pv = (i: number) => (i === 0 ? payment * months : (payment * (1 - (1 + i) ** -months)) / i);
  if (pv(0) <= received) return 0;
  let lo = 0, hi = 1;
  while (pv(hi) > received && hi < 1e6) hi *= 2;
  for (let k = 0; k < 100; k++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > received) lo = mid; else hi = mid;
  }
  return hi;
}

/** Сунгалт: үндсэн өр буурахгүй, төлсөн шимтгэл бүхэлдээ алдагдал. */
export function extensionCost(amount: number, feePerExtension: number, times: number) {
  const paid = feePerExtension * times;
  return { paid, stillOwed: amount, percent: amount > 0 ? (paid / amount) * 100 : 0 };
}

export interface LoanImpact {
  affordable: boolean;
  dti: number | null;
  /** Төлөвлөгөө хэдэн сараар хойшлох. null = бүрэн дуусахгүй болно */
  delay: number | null;
  before: number | null;
  after: number | null;
}

export function loanImpact(debts: Debt[], loan: LoanInput, cost: LoanCost, opts: { available: number; income: number; extra: number; strategy: Strategy }): LoanImpact {
  const due = totalMin(debts);
  const roomBefore = Math.max(0, opts.available - due);
  const roomAfter = opts.available - due - cost.payment;
  const extraBefore = Math.min(opts.extra, roomBefore);
  const added: Debt = {
    id: 'new-loan', name: 'Шинэ зээл', type: 'other', balance: loan.amount, startBalance: loan.amount,
    monthlyRate: loan.monthlyRate, minPayment: cost.payment, dueDay: 1, overdue: false, createdAt: '2000-01-01',
  };
  const a = simulate(debts, { extra: extraBefore, strategy: opts.strategy });
  const b = simulate([...debts, added], { extra: Math.max(0, Math.min(opts.extra, roomAfter)), strategy: opts.strategy });
  const affordable = roomAfter >= 0;
  const before = a.feasible ? a.months : null;
  const after = b.feasible && affordable ? b.months : null;
  return {
    affordable, before, after,
    dti: opts.income > 0 ? (due + cost.payment) / opts.income : null,
    delay: before !== null && after !== null ? Math.max(0, after - before) : null,
  };
}
