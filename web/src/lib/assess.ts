import { activeDebts, minimalExtra, payoffOrder, simulate, totalMin, type Simulation } from './engine';
import type { AppState, Debt } from './types';

/** Монголбанкны банкны хэрэглээний зээлийн өр, орлогын харьцааны дээд хязгаар (2026 оны 1-р сар). */
export const DTI_LIMIT = 0.45;

export type Path = 'free' | 'crisis' | 'raise' | 'catchup' | 'tight' | 'plan';

export interface Assessment {
  path: Path;
  active: Debt[];
  total: number;
  /** Сард заавал төлөх нийт дүн */
  due: number;
  /** Амьжиргааны дараа өрөнд гаргаж чадах дүн */
  available: number;
  /** available - due. Хасах бол хүрэхгүй байгаа дүн */
  surplus: number;
  /** Бодит боломжид багтаасан нэмэлт төлбөр */
  extra: number;
  neededExtra: number | null;
  dti: number | null;
  overdue: Debt[];
  order: Debt[];
  plan: Simulation;
  /** Зөвхөн доод төлбөр, чөлөөлөгдсөн мөнгийг шилжүүлэхгүй */
  baseline: Simulation;
}

export function assess({ debts, profile }: Pick<AppState, 'debts' | 'profile'>): Assessment {
  const active = activeDebts(debts);
  const due = totalMin(active);
  const available = Math.max(0, profile.income - profile.essentials);
  const surplus = profile.income - profile.essentials - due;
  const room = Math.max(0, surplus);
  const extra = Math.min(Math.max(0, profile.extra), room);
  const dti = profile.income > 0 ? due / profile.income : null;
  const overdue = active.filter((d) => d.overdue);
  const plan = simulate(active, { extra, strategy: profile.strategy });
  const baseline = simulate(active, { rollover: false, strategy: profile.strategy });
  const neededExtra = plan.feasible ? extra : minimalExtra(active, profile.strategy, room);

  let path: Path = 'plan';
  if (!active.length) path = 'free';
  else if (surplus < 0 || neededExtra === null) path = 'crisis';
  else if (!plan.feasible) path = 'raise';
  else if (overdue.length) path = 'catchup';
  else if ((dti ?? 1) > DTI_LIMIT || profile.situation !== 'ok' || surplus < profile.income * 0.05) path = 'tight';

  return {
    path, active, due, available, surplus, extra, neededExtra, dti, overdue, plan, baseline,
    total: active.reduce((s, d) => s + d.balance, 0),
    order: payoffOrder(active, profile.strategy),
  };
}

/** Байгаа мөнгийг зээлдүүлэгчдэд төлбөрт нь хувь тэнцүүлж хуваана (1,000₮ хүртэл доош). */
export function proportionalOffers(debts: Debt[], available: number): { debt: Debt; offer: number }[] {
  const active = activeDebts(debts);
  const due = totalMin(active);
  return active.map((debt) => {
    const own = Math.min(debt.minPayment, debt.balance);
    if (due <= 0) return { debt, offer: 0 };
    if (available >= due) return { debt, offer: own };
    return { debt, offer: Math.floor((Math.max(0, available) * own) / due / 1000) * 1000 };
  });
}
