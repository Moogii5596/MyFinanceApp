'use client';
import { useState } from 'react';
import { Field, Modal, MoneyField } from '@/components/fields';
import { MonthPicker } from '@/components/MonthPicker';
import { Ready } from '@/components/Shell';
import { money } from '@/lib/format';
import { budgetRows, byCategory, categoryUsed, DEBT_CATEGORY, monthOf, shiftMonth } from '@/lib/money';
import { newId, update } from '@/lib/store';
import type { AppState, Category } from '@/lib/types';

export function Budget() { return <Ready>{(s) => <Body state={s} />}</Ready>; }
const STATUS = { ok: '', near: 'Дөхөж байна', over: 'Хэтэрсэн' };

function Body({ state }: { state: AppState }) {
  const [month, setMonth] = useState(monthOf(new Date()));
  const [edit, setEdit] = useState<Category | null>(null);
  const [adding, setAdding] = useState(false);
  const rows = budgetRows(state, month);
  const spent = byCategory(state.txs, month), previous = byCategory(state.txs, shiftMonth(monthOf(new Date()), -1));
  const limit = rows.reduce((n, r) => n + r.limit, 0), used = rows.reduce((n, r) => n + r.spent, 0);
  // Зээлийн төлбөрийг өрийн төлөвлөгөө хянадаг тул төсөвт давхар тавихгүй.
  const rest = state.categories.filter((c) => c.kind === 'expense' && c.id !== DEBT_CATEGORY && !state.budgets[c.id]);
  const suggested = Object.fromEntries(rest.filter((c) => previous[c.id] > 0).map((c) => [c.id, Math.ceil(previous[c.id] / 10_000) * 10_000]));
  return (
    <>
      <h1>Төсөв</h1>
      <MonthPicker month={month} onChange={setMonth} />
      {rows.length > 0 ? <>
        <section><p className="verdict"><small>{limit >= used ? 'Төсвөөс үлдсэн' : 'Төсвөөс хэтэрсэн'}</small>{money(Math.abs(limit - used))}</p><p>{money(limit)}-ийн хязгаараас {money(used)} зарцуулсан.</p></section>
        <section>{rows.map((r) => <button key={r.category.id} className="bar-row press" onClick={() => setEdit(r.category)} aria-label={`${r.category.name} төсөв засах`}>
          <span><b>{r.category.name}</b><span>{money(r.spent)} / {money(r.limit)}</span></span>
          <span className={`meter ${r.state}`}><i style={{ width: `${Math.min(100, (r.spent / r.limit) * 100)}%` }} /></span>
          <small className={r.state === 'ok' ? '' : 'late'}>{STATUS[r.state] && `${STATUS[r.state]} · `}{r.left < 0 ? `${money(-r.left)} илүү гарсан` : `${money(r.left)} үлдсэн`}</small></button>)}</section>
      </> : <section><p className="lead">Ангилал бүрт сарын хязгаар тавибал хэтрэхээс өмнө нүүрэнд сануулна. Хамгийн их мөнгө явдаг 2–3 ангиллаас эхлээрэй.</p></section>}
      {Object.keys(suggested).length > 0 && <div className="notice"><b>Өнгөрсөн сарын зарлагаар бөглөх үү?</b> Хязгааргүй {Object.keys(suggested).length} ангилалд өнгөрсөн сард зарцуулсан дүнг тавина. Дараа нь засаж болно.<div className="row"><button onClick={() => update((s) => ({ ...s, budgets: { ...suggested, ...s.budgets } }))}>Бөглөх</button></div></div>}
      <section><div className="head"><h2>Хязгаар тавиагүй</h2><button className="quiet" onClick={() => setAdding(true)}>Ангилал нэмэх</button></div>
        <ul className="lines">{rest.map((c) => <li key={c.id}><span><b>{c.name}</b>{spent[c.id] > 0 && <small>{money(spent[c.id])} зарцуулсан</small>}</span><button onClick={() => setEdit(c)} aria-label={`${c.name}: хязгаар тавих`}>Хязгаар тавих</button></li>)}</ul></section>
      {edit && <Limit state={state} category={edit} previous={previous[edit.id]} onClose={() => setEdit(null)} />}
      {adding && <NewCategory state={state} onClose={() => setAdding(false)} />}
    </>
  );
}

function Limit({ state, category: c, previous, onClose }: { state: AppState; category: Category; previous?: number; onClose: () => void }) {
  const [limit, setLimit] = useState(state.budgets[c.id] ?? 0);
  const save = (n: number) => { update((s) => { const { [c.id]: _, ...rest } = s.budgets; return { ...s, budgets: n ? { ...rest, [c.id]: n } : rest }; }); onClose(); };
  return <Modal title={c.name} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); save(limit); }}>
    <MoneyField autoFocus label="Сарын хязгаар" value={limit} onChange={setLimit} hint={previous ? `Өнгөрсөн сард ${money(previous)} зарцуулсан.` : 'Сар бүр ижил хязгаар үйлчилнэ.'} />
    <div className="row"><button className="primary">Хадгалах</button>{state.budgets[c.id] > 0 && <button type="button" onClick={() => save(0)}>Хязгаарыг авах</button>}
      {!categoryUsed(state, c.id) && <button type="button" className="danger" onClick={() => { update((s) => { const { [c.id]: _, ...budgets } = s.budgets; return { ...s, budgets, categories: s.categories.filter((x) => x.id !== c.id) }; }); onClose(); }}>Ангиллыг устгах</button>}</div>
  </form></Modal>;
}

function NewCategory({ state, onClose }: { state: AppState; onClose: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('expense');
  const n = name.trim(), taken = state.categories.some((c) => c.kind === kind && c.name.toLowerCase() === n.toLowerCase());
  return <Modal title="Ангилал нэмэх" onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); if (!n || taken) return; update((s) => ({ ...s, categories: [...s.categories, { id: newId(), name: n, kind }] })); onClose(); }}>
    <div className="tabs full" role="group" aria-label="Төрөл"><button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>Зарлага</button><button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>Орлого</button></div>
    <Field label="Нэр" hint={taken ? 'Ийм нэртэй ангилал байна.' : undefined}>{(id) => <input id={id} autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    <button className="primary" disabled={!n || taken}>Нэмэх</button></form></Modal>;
}
