'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Modal } from '@/components/fields';
import { MonthPicker } from '@/components/MonthPicker';
import { Ready } from '@/components/Shell';
import { TxForm } from '@/components/TxForm';
import { fromIso } from '@/lib/dates';
import { money, monthDay } from '@/lib/format';
import { monthOf, monthTotals } from '@/lib/money';
import type { AppState, Tx } from '@/lib/types';

export function Transactions() { return <Ready>{(s) => <Body state={s} />}</Ready>; }

/** Огноогоор бүлэглэсэн жагсаалт. Мөр дээр дарж засна. */
export function TxList({ state, txs }: { state: AppState; txs: Tx[] }) {
  const [edit, setEdit] = useState<Tx | null>(null);
  const account = (id?: string) => state.accounts.find((a) => a.id === id)?.name ?? '';
  const days = [...new Set(txs.map((t) => t.date))];
  return (
    <>
      {days.map((d) => <div key={d} className="day"><h3>{monthDay(fromIso(d))}</h3><ul>{txs.filter((t) => t.date === d).map((t) => {
        const name = t.kind === 'transfer' ? 'Шилжүүлэг' : state.categories.find((c) => c.id === t.categoryId)?.name;
        return <li key={t.id}><button onClick={() => setEdit(t)}><span><b>{t.note || name}</b><small>{t.kind === 'transfer' ? `${account(t.accountId)} → ${account(t.toAccountId)}` : `${t.note ? `${name} · ` : ''}${account(t.accountId)}`}</small></span><span className={`amount ${t.kind}`}>{t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''}{money(t.amount)}</span></button></li>;
      })}</ul></div>)}
      {edit && (edit.paymentId
        ? <Modal title="Өрийн төлбөр" onClose={() => setEdit(null)}><p>Энэ гүйлгээ өрийн үлдэгдэлтэй холбоотой. Өөрчлөх бол Өрүүд хэсгийн төлбөрийн түүхээс буцаагаад дахин бүртгээрэй.</p><div className="row"><Link className="button primary" href="/debts">Өрүүд рүү очих</Link></div></Modal>
        : <TxForm state={state} tx={edit} onClose={() => setEdit(null)} />)}
    </>
  );
}

function Body({ state }: { state: AppState }) {
  const [month, setMonth] = useState(monthOf(new Date()));
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const t = monthTotals(state.txs, month);
  const inMonth = state.txs.filter((x) => x.date.startsWith(month));
  const needle = q.trim().toLowerCase();
  const shown = inMonth.filter((x) => (!filter || x.kind === filter || x.categoryId === filter) && (!needle || `${x.note} ${state.categories.find((c) => c.id === x.categoryId)?.name ?? ''}`.toLowerCase().includes(needle)))
    .reverse().sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="head title"><h1>Гүйлгээ</h1><button className="primary" onClick={() => setAdding(true)}>Гүйлгээ нэмэх</button></div>
      <MonthPicker month={month} onChange={setMonth} />
      <dl className="figures"><div><dt>Орлого</dt><dd>{money(t.income)}</dd></div><div><dt>Зарлага</dt><dd>{money(t.expense)}</dd></div><div><dt>Зөрүү</dt><dd>{money(t.net)}</dd></div></dl>
      {inMonth.length > 0 && <div className="two filters">
        <input type="search" aria-label="Гүйлгээ хайх" placeholder="Хайх" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Шүүх" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Бүх гүйлгээ</option><option value="income">Зөвхөн орлого</option><option value="expense">Зөвхөн зарлага</option><option value="transfer">Шилжүүлэг</option>{state.categories.filter((c) => inMonth.some((x) => x.categoryId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>}
      {shown.length ? <TxList state={state} txs={shown} /> : <p className="placeholder">{inMonth.length ? 'Хайлтад тохирох гүйлгээ алга.' : 'Энэ сард гүйлгээ бичээгүй байна.'}</p>}
      {adding && <TxForm state={state} onClose={() => setAdding(false)} />}
    </>
  );
}
