'use client';
import { useState } from 'react';
import { MonthPicker, monthName } from '@/components/MonthPicker';
import { Ready } from '@/components/Shell';
import { money, percent, shortMoney } from '@/lib/format';
import { byCategory, monthOf, monthTotals, shiftMonth } from '@/lib/money';
import type { AppState } from '@/lib/types';

export function Report() { return <Ready>{(s) => <Body state={s} />}</Ready>; }

function Body({ state }: { state: AppState }) {
  const [month, setMonth] = useState(monthOf(new Date()));
  const [at, setAt] = useState<string | null>(null);
  const t = monthTotals(state.txs, month);
  const now = byCategory(state.txs, month), before = byCategory(state.txs, shiftMonth(month, -1));
  const rows = Object.entries(now).sort((a, b) => b[1] - a[1]);
  const months = Array.from({ length: 6 }, (_, i) => monthTotals(state.txs, shiftMonth(month, i - 5)));
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const shown = months.find((m) => m.month === at);
  const current = month === monthOf(new Date());
  return (
    <>
      <h1>Тайлан</h1><MonthPicker month={month} onChange={setMonth} />
      <section><p className="verdict"><small>{t.net >= 0 ? 'Орлогоос үлдсэн' : 'Орлогоосоо илүү зарцуулсан'}</small>{money(Math.abs(t.net))}</p>
        <p>Орлого {money(t.income)}, зарлага {money(t.expense)}.{t.income > 0 && t.net > 0 && ` Орлогынхоо ${percent((t.net / t.income) * 100)}-ийг үлдээсэн.`}</p></section>
      <section><h2>Мөнгө хаашаа явсан</h2>
        {rows.length ? rows.map(([id, amount]) => {
          const diff = amount - (before[id] ?? 0);
          return <div key={id} className="bar-row"><div><b>{state.categories.find((c) => c.id === id)?.name}</b><span>{money(amount)}</span></div><div className="bar"><i style={{ width: `${(amount / rows[0][1]) * 100}%` }} /></div><small>Зарлагын {percent((amount / t.expense) * 100)}{!current && before[id] > 0 && diff !== 0 && ` · өмнөх сараас ${money(Math.abs(diff))} ${diff > 0 ? 'их' : 'бага'}`}</small></div>;
        }) : <p className="placeholder">Энэ сард зарлага бичээгүй байна.</p>}</section>
      <section><div className="head"><h2>Сүүлийн 6 сар</h2><span className="keys"><span><i className="in" />Орлого</span><span><i className="ex" />Зарлага</span></span></div>
        <div className="columns" onPointerLeave={() => setAt(null)}>{months.map((m) => <button key={m.month} onPointerEnter={() => setAt(m.month)} onFocus={() => setAt(m.month)} onBlur={() => setAt(null)} onClick={() => setMonth(m.month)} aria-label={`${monthName(m.month)}: орлого ${money(m.income)}, зарлага ${money(m.expense)}`}>
          <span className="pair"><i className="in" style={{ height: `${(m.income / max) * 100}%` }} /><i className="ex" style={{ height: `${(m.expense / max) * 100}%` }} /></span><small>{Number(m.month.slice(5))} сар</small></button>)}</div>
        <p className="hint" aria-live="polite">{shown ? `${monthName(shown.month)}: орлого ${money(shown.income)}, зарлага ${money(shown.expense)}.` : `Хамгийн өндөр багана ${shortMoney(max)}₮. Баганыг сонгож тухайн сарыг нээнэ.`}</p>
        <details><summary>Хүснэгтээр харах</summary><div className="scroll"><table><thead><tr><th>Сар</th><th>Орлого</th><th>Зарлага</th><th>Зөрүү</th></tr></thead><tbody>{months.map((m) => <tr key={m.month}><td>{m.month.replace('-', '.')}</td><td>{money(m.income)}</td><td>{money(m.expense)}</td><td>{money(m.net)}</td></tr>)}</tbody></table></div></details></section>
    </>
  );
}
