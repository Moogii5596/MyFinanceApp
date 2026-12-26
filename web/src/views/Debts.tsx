'use client';
import { useState } from 'react';
import { DebtHero, DebtNext } from './DebtSummary';
import { assess } from '@/lib/assess';
import { DebtForm } from '@/components/DebtForm';
import { Modal } from '@/components/fields';
import { PayForm } from '@/components/PayForm';
import { Ready } from '@/components/Shell';
import { fromIso } from '@/lib/dates';
import { money, monthDay, percent } from '@/lib/format';
import { removeDebt, undoLastPayment } from '@/lib/state';
import { update } from '@/lib/store';
import { DEBT_TYPES, type AppState, type Debt } from '@/lib/types';

export function Debts() { return <Ready>{(s) => <List state={s} />}</Ready>; }

function List({ state }: { state: AppState }) {
  const [edit, setEdit] = useState<Debt | 'new' | null>(null);
  const [pay, setPay] = useState<{ debt: Debt; amount?: number } | null>(null);
  const a = assess(state);
  const start = state.debts.reduce((n, d) => n + d.startBalance, 0), cleared = Math.max(0, start - a.total);
  const [remove, setRemove] = useState<Debt | null>(null);
  const open = state.debts.filter((d) => d.balance > 0), done = state.debts.filter((d) => d.balance === 0);
  const save = (d: Debt) => { update((s) => ({ ...s, debts: s.debts.some((x) => x.id === d.id) ? s.debts.map((x) => (x.id === d.id ? d : x)) : [...s.debts, d] })); setEdit(null); };
  const card = (d: Debt) => {
    const payments = state.payments.filter((p) => p.debtId === d.id).reverse();
    return (
      <article key={d.id} className="debt">
        <div className="head"><div><h2>{d.name}</h2><small>{DEBT_TYPES[d.type]}{d.overdue && <b className="late"> · Хугацаа хэтэрсэн</b>}</small></div><strong>{d.balance ? money(d.balance) : 'Дууссан'}</strong></div>
        {d.balance > 0 && <p className="facts"><span>Сарын хүү {percent(d.monthlyRate, 2)}</span><span>Сард {money(d.minPayment)}</span><span>Сар бүрийн {d.dueDay}-нд</span></p>}
        <div className="row">
          {d.balance > 0 && <button className="primary" onClick={() => setPay({ debt: d })}>Төлбөр бүртгэх</button>}
          {d.balance > 0 && <button onClick={() => setEdit(d)}>Засах</button>}
          <button className="quiet" onClick={() => setRemove(d)}>Устгах</button>
        </div>
        {payments.length > 0 && <details><summary>Төлбөрийн түүх ({payments.length})</summary>
          <ul className="history">{payments.map((p, i) => <li key={p.id}><span>{p.date.slice(0, 4)} оны {monthDay(fromIso(p.date))}</span><b>{money(p.amount)}</b>{i === 0 && <button className="link" onClick={() => update((s) => undoLastPayment(s, d.id))}>Буцаах</button>}</li>)}</ul></details>}
      </article>
    );
  };
  return (
    <>
      <div className="head title"><h1>Өрүүд</h1><button className="primary" onClick={() => setEdit('new')}>Өр нэмэх</button></div>
      {state.debts.length > 0 && <DebtHero a={a} />}
      <DebtNext a={a} rolledOver={state.profile.rolledOver} onPay={(debt, amount) => setPay({ debt, amount })} />
      {cleared > 0 && a.total > 0 && <section><p>Үндсэн өрөөс <b>{money(cleared)}</b> дарлаа. Үлдсэн нь <b>{money(a.total)}</b>.</p><div className="meter" role="progressbar" aria-label="Дарсан өр" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((cleared / start) * 100)}><i style={{ width: `${(cleared / start) * 100}%` }} /></div></section>}
      {open.map(card)}
      {!open.length && <p>Төлөх өр бүртгэгдээгүй байна. Банк, аппын зээл, хуваан төлөлт, хувь хүнээс авсан өрөө нэмбэл хэзээ дуусахыг тооцоолно.</p>}
      {done.length > 0 && <><h2 className="group">Дарсан өрүүд</h2>{done.map(card)}</>}
      {edit && <Modal title={edit === 'new' ? 'Өр нэмэх' : 'Өр засах'} onClose={() => setEdit(null)}><DebtForm debt={edit === 'new' ? undefined : edit} onSave={save} onCancel={() => setEdit(null)} /></Modal>}
      {pay && <PayForm debt={pay.debt} suggested={pay.amount} state={state} onClose={() => setPay(null)} />}
      {remove && <Modal title={`"${remove.name}" өрийг устгах уу?`} onClose={() => setRemove(null)}><p>Төлбөрийн түүх нь хамт устана. Гүйлгээнд бүртгэгдсэн зарлага хэвээр үлдэнэ. Өрөө дуусгасан бол устгахын оронд төлбөрөө бүртгээрэй, явц тань үлдэнэ.</p>
        <div className="row"><button className="danger" onClick={() => { update((s) => removeDebt(s, remove.id)); setRemove(null); }}>Устгах</button><button onClick={() => setRemove(null)}>Болих</button></div></Modal>}
    </>
  );
}
