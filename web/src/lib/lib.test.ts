import { describe, expect, it } from 'vitest';
import { assess, proportionalOffers } from './assess';
import { estimateBalance, fromIso, iso, nextDue, toIcs } from './dates';
import { minimalExtra, payoffOrder, simulate, totalMin } from './engine';
import { duration, durationBy, money, parseDecimal, parseMoney } from './format';
import { extensionCost, loanCost, loanImpact } from './loan';
import { demoState, emptyState, parseState, recordPayment, undoLastPayment } from './state';
import type { Debt } from './types';

const debt = (o: Partial<Debt> = {}): Debt => ({
  id: 'a', name: 'A', type: 'app', balance: 1_000_000, startBalance: 1_000_000, monthlyRate: 2, minPayment: 100_000, dueDay: 10, overdue: false, createdAt: '2026-01-01', ...o,
});
const small = debt({ id: 's', balance: 300_000, monthlyRate: 1, minPayment: 30_000 });
const pricey = debt({ id: 'p', balance: 2_000_000, monthlyRate: 5, minPayment: 150_000 });

describe('simulate', () => {
  it('хүүгүй өрийг яг хуваана', () => {
    const r = simulate([debt({ monthlyRate: 0 })]);
    expect(r).toMatchObject({ feasible: true, months: 10, totalInterest: 0, totalPaid: 1_000_000 });
  });
  it('гар тооцоотой таарна: 200,000₮, 10%, сард 110,000₮', () => {
    // 1: 220,000-110,000=110,000; 2: 121,000-110,000=11,000; 3: 12,100 төлж дуусна
    const r = simulate([debt({ balance: 200_000, monthlyRate: 10, minPayment: 110_000 })]);
    expect(r.timeline).toEqual([200_000, 110_000, 11_000, 0]);
    expect(r.totalInterest).toBe(32_100);
  });
  it('төлсөн = үндсэн өр + хүү', () => {
    for (const strategy of ['snowball', 'avalanche'] as const) {
      const r = simulate([small, pricey, debt()], { extra: 70_000, strategy });
      expect(r.totalPaid).toBe(3_300_000 + r.totalInterest);
      expect(r.payoffs).toHaveLength(3);
    }
  });
  it('төлбөр хүүгээс хэтрэхгүй бол биелэх боломжгүй гэж хэлнэ', () => {
    expect(simulate([debt({ monthlyRate: 10, minPayment: 100_000 })]).feasible).toBe(false);
  });
  it('нэмж төлбөл хурдан, хямд', () => {
    const a = simulate([small, pricey]), b = simulate([small, pricey], { extra: 50_000 });
    expect(b.months).toBeLessThan(a.months);
    expect(b.totalInterest).toBeLessThan(a.totalInterest);
  });
  it('өндөр хүүгээс эхлэх нь энэ жишээнд хүү хэмнэнэ', () => {
    const o = { extra: 100_000 };
    expect(simulate([small, pricey], { ...o, strategy: 'avalanche' }).totalInterest).toBeLessThan(simulate([small, pricey], { ...o, strategy: 'snowball' }).totalInterest);
  });
  it('дараалал: арга ба хугацаа хэтэрсэн өр', () => {
    expect(payoffOrder([pricey, small], 'snowball')[0].id).toBe('s');
    expect(payoffOrder([small, pricey], 'avalanche')[0].id).toBe('p');
    expect(payoffOrder([small, { ...pricey, overdue: true }], 'snowball')[0].id).toBe('p');
  });
  it('шаардлагатай хамгийн бага нэмэлтийг олно', () => {
    const d = [debt({ monthlyRate: 10, minPayment: 100_000 })];
    const x = minimalExtra(d, 'snowball', 100_000)!;
    expect(x).toBeGreaterThan(0);
    expect(simulate(d, { extra: x }).feasible).toBe(true);
    expect(simulate(d, { extra: x - 1000 }).feasible).toBe(false);
    expect(minimalExtra(d, 'snowball', 0)).toBeNull();
  });
});

describe('assess', () => {
  const s = (income: number, essentials: number, debts: Debt[], extra = 0) => assess({ debts, profile: { ...emptyState().profile, income, essentials, extra } });
  it('замыг зөв сонгоно', () => {
    expect(s(1e6, 5e5, []).path).toBe('free');
    expect(s(1e6, 950_000, [debt()]).path).toBe('crisis');
    expect(s(2e6, 1e6, [debt({ overdue: true })]).path).toBe('catchup');
    expect(s(2e6, 1e6, [debt()]).path).toBe('plan');
    expect(s(200_000, 0, [debt()]).path).toBe('tight');
    expect(s(2e6, 1e6, [debt({ monthlyRate: 10 })]).path).toBe('raise');
    expect(s(1e6, 9e5, [debt({ monthlyRate: 10 })]).path).toBe('crisis');
  });
  it('дутуу дүн, нэмэлтийн хязгаар', () => {
    expect(s(1e6, 950_000, [debt()]).surplus).toBe(-50_000);
    expect(s(1e6, 850_000, [debt()], 900_000).extra).toBe(50_000);
  });
  it('санал болгох дүн байгаа мөнгөөс хэтрэхгүй', () => {
    const o = proportionalOffers([small, pricey, debt()], 140_000);
    expect(o.map((x) => x.offer)).toEqual([15_000, 75_000, 50_000]);
    expect(proportionalOffers([small], 0)[0].offer).toBe(0);
  });
});

describe('loan', () => {
  it('тэнцүү төлбөр: 1 сая, сарын 2%, 12 сар', () => {
    const c = loanCost({ amount: 1_000_000, months: 12, monthlyRate: 2, feePercent: 0 })!;
    expect(c.payment).toBe(94_560);
    expect(c.effectiveMonthly).toBeCloseTo(2, 3);
  });
  it('шимтгэл бодит хүүг өсгөнө', () => {
    const c = loanCost({ amount: 100_000, months: 1, monthlyRate: 3, feePercent: 5 })!;
    expect(c.received).toBe(95_000);
    expect(c.cost).toBe(8_000);
    expect(c.effectiveMonthly).toBeCloseTo((8 / 95) * 100, 4);
  });
  it('буруу оролт', () => {
    expect(loanCost({ amount: 0, months: 1, monthlyRate: 1, feePercent: 0 })).toBeNull();
    expect(loanCost({ amount: 1, months: 0, monthlyRate: 1, feePercent: 0 })).toBeNull();
  });
  it('сунгалт үндсэн өрийг бууруулахгүй', () => expect(extensionCost(500_000, 40_000, 5)).toEqual({ paid: 200_000, stillOwed: 500_000, percent: 40 }));
  it('шинэ зээл төлөвлөгөөг хойшлуулна, багтахгүй бол хэлнэ', () => {
    const loan = { amount: 2_000_000, months: 24, monthlyRate: 3, feePercent: 0 };
    const c = loanCost(loan)!;
    const base = { income: 2e6, extra: 100_000, strategy: 'snowball' as const };
    expect(loanImpact([debt()], loan, c, { ...base, available: 400_000 }).delay).toBeGreaterThan(0);
    expect(loanImpact([debt()], loan, c, { ...base, available: 150_000 })).toMatchObject({ affordable: false, after: null, delay: null });
  });
});

describe('dates', () => {
  const pay = { id: 'x', debtId: 'a', amount: 1, date: '2026-02-03', balanceBefore: 2, balanceAfter: 1, overdueBefore: false };
  it('31-ний төлбөр 2-р сарын сүүлийн өдөр', () => expect(iso(nextDue(debt({ dueDay: 31 }), [], fromIso('2026-02-10')).date)).toBe('2026-02-28'));
  it('төлсөн бол дараа сар, төлөөгүй бол хоцролт', () => {
    expect(iso(nextDue(debt(), [pay], fromIso('2026-02-05')).date)).toBe('2026-03-10');
    expect(nextDue(debt(), [], fromIso('2026-02-15')).days).toBe(-5);
  });
  it('шинэ өрийг хоцорсон гэж үзэхгүй', () => expect(iso(nextDue(debt({ createdAt: '2026-12-15' }), [], fromIso('2026-12-15')).date)).toBe('2027-01-10'));
  it('үлдэгдэл: сард нэг л удаа хүү', () => {
    expect(estimateBalance(debt(), [], 100_000, '2026-02-04')).toBe(920_000);
    expect(estimateBalance(debt(), [pay], 100_000, '2026-02-04')).toBe(900_000);
  });
  it('ics мөр 75 байтаас хэтрэхгүй', () => {
    const t = toIcs([nextDue(debt({ dueDay: 31, name: 'Маш урт нэртэй, зээлийн байгууллагын утасны хуваан төлөлт' }), [], fromIso('2026-02-10'))], new Date());
    expect(t).toContain('BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
    for (const l of t.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('state', () => {
  it('төлбөр бүртгээд буцаахад анхны байдалд орно', () => {
    const s = { ...emptyState(), debts: [debt({ overdue: true })] };
    const r = recordPayment(s, 'a', { id: '1', amount: 5, date: '2026-02-01', balanceAfter: 0, stillOverdue: true });
    expect(r.debts[0]).toMatchObject({ balance: 0, overdue: false });
    expect(undoLastPayment(r, 'a')).toEqual(s);
  });
  it('нөөц файл эргэж уншигдана, буруу файлыг татгалзана', () => {
    const s = demoState(fromIso('2026-12-26'));
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(() => parseState({})).toThrow();
    expect(() => parseState({ ...s, debts: [{ ...s.debts[0], balance: -1 }] })).toThrow();
  });
  it('жишээ биелэх төлөвлөгөөтэй', () => {
    const s = demoState(fromIso('2026-12-26'));
    expect(assess(s).plan.feasible).toBe(true);
    expect(totalMin(s.debts)).toBe(930_000);
  });
});

it('format', () => {
  expect(money(-1234567)).toBe('−1,234,567₮');
  expect(parseMoney('1,200 000₮')).toBe(1_200_000);
  expect(parseDecimal('2,5')).toBe(2.5);
  expect(duration(26)).toBe('2 жил 2 сар');
  expect(duration(12)).toBe('1 жил');
  expect(durationBy(15)).toBe('1 жил 3 сараар');
  expect(durationBy(24)).toBe('2 жилээр');
});
