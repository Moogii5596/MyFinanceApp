import { parseState } from './state';
import type { AppState } from './types';

type Obj = Record<string, unknown>;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Сүүлд синк хийснээс хойш аль тал өөрчилснийг нь авна. Хоёулаа өөрчилсөн бол энэ төхөөрөмжийнх. */
function pick(base: unknown, mine: unknown, theirs: unknown, key = ''): unknown {
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  // Хоёр төхөөрөмж дээр төлсөн бол хоёр төлбөр хоёулаа хасагдана.
  if (key === 'balance' && [base, mine, theirs].every((v) => typeof v === 'number')) return Math.max(0, (theirs as number) + (mine as number) - (base as number));
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    if ([...mine, ...theirs].every(isObj)) return list((base as Obj[] | undefined) ?? [], mine, theirs);
    return [...new Set([...theirs, ...mine])];
  }
  if (isObj(mine) && isObj(theirs)) return fields(isObj(base) ? base : {}, mine, theirs);
  // Нэг тал нь устгаж, нөгөө нь зассан бол зассаныг үлдээнэ.
  return mine === undefined ? theirs : mine;
}
function fields(base: Obj, mine: Obj, theirs: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = pick(base[k], mine[k], theirs[k], k); if (v !== undefined) out[k] = v; }
  return out;
}
function list(base: Obj[], mine: Obj[], theirs: Obj[]) {
  const by = (xs: Obj[]) => new Map(xs.map((x) => [x.id, x]));
  const b = by(base), m = by(mine), t = by(theirs);
  return [...new Set([...t.keys(), ...m.keys()])].map((id) => pick(b.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined);
}

export function mergeStates(base: AppState, mine: AppState, theirs: AppState): AppState {
  const s = pick(base, mine, theirs) as AppState;
  // Нэг тал устгасан данс, ангиллыг нөгөө тал ашигласан бол буцааж нэмнэ.
  const restore = <T extends { id: string }>(xs: T[], ids: (string | undefined)[], from: T[]) =>
    [...xs, ...from.filter((x, i) => ids.includes(x.id) && !xs.some((y) => y.id === x.id) && from.findIndex((y) => y.id === x.id) === i)];
  const debts = new Set(s.debts.map((d) => d.id));
  return parseState({
    ...s,
    payments: s.payments.filter((p) => debts.has(p.debtId)),
    accounts: restore(s.accounts, [...s.txs, ...s.recurring].flatMap((t) => [t.accountId, 'toAccountId' in t ? t.toAccountId : undefined]), [...mine.accounts, ...theirs.accounts, ...base.accounts]),
    categories: restore(s.categories, [...[...s.txs, ...s.recurring].map((t) => t.categoryId), ...Object.keys(s.budgets)], [...mine.categories, ...theirs.categories, ...base.categories]),
  });
}
