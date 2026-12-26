'use client';
import { useState } from 'react';
import { Field, Modal, MoneyField } from '@/components/fields';
import { Ready } from '@/components/Shell';
import { TxForm } from '@/components/TxForm';
import { money } from '@/lib/format';
import { accountBalance, accountUsed, openingFor, totalBalance } from '@/lib/money';
import { newId, update } from '@/lib/store';
import { ACCOUNT_TYPES, type Account, type AccountType, type AppState } from '@/lib/types';

export function Accounts() { return <Ready>{(s) => <Body state={s} />}</Ready>; }

function Body({ state }: { state: AppState }) {
  const [edit, setEdit] = useState<Account | 'new' | null>(null);
  const [transfer, setTransfer] = useState(false);
  return (
    <>
      <div className="head title"><h1>Данс</h1><button className="primary" onClick={() => setEdit('new')}>Данс нэмэх</button></div>
      <p className="verdict"><small>Нийт мөнгө</small>{money(totalBalance(state))}</p>
      <ul className="lines">{state.accounts.map((a) => <li key={a.id}><span><b>{a.name}</b><small>{ACCOUNT_TYPES[a.type]}</small></span><span className="amount">{money(accountBalance(state, a.id))}</span><button onClick={() => setEdit(a)} aria-label={`${a.name} засах`}>Засах</button></li>)}</ul>
      {state.accounts.length > 1 && <div className="row"><button onClick={() => setTransfer(true)}>Данс хооронд шилжүүлэх</button></div>}
      <section><h2>Сар бүр давтагддаг</h2>{state.recurring.length ? <ul className="lines">{state.recurring.map((r) => <li key={r.id}><span><b>{r.name}</b><small>Сар бүрийн {r.day}-нд · {r.kind === 'income' ? 'орлого' : 'зарлага'}</small></span><span className="amount">{money(r.amount)}</span><button className="quiet" aria-label={`${r.name}: сануулахаа болих`} onClick={() => update((s) => ({ ...s, recurring: s.recurring.filter((x) => x.id !== r.id) }))}>Болих</button></li>)}</ul> : <p>Байр, интернэт, цалин зэргийг гүйлгээ нэмэхдээ "Сар бүр давтагддаг" гэж тэмдэглэвэл нүүрэнд сануулна.</p>}</section>
      {edit && <Form state={state} account={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {transfer && <TxForm state={state} kind="transfer" onClose={() => setTransfer(false)} />}
    </>
  );
}

function Form({ state, account, onClose }: { state: AppState; account?: Account; onClose: () => void }) {
  const was = account ? accountBalance(state, account.id) : 0;
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank');
  const [balance, setBalance] = useState(Math.abs(was));
  const [negative, setNegative] = useState(was < 0);
  const canDelete = account && state.accounts.length > 1 && !accountUsed(state, account.id);
  return <Modal title={account ? 'Данс засах' : 'Данс нэмэх'} onClose={onClose}><form className="stack" onSubmit={(e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const actual = negative ? -balance : balance;
    update((s) => account ? { ...s, accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, name: name.trim(), type, opening: openingFor(s, a.id, actual) } : a)) } : { ...s, accounts: [...s.accounts, { id: newId(), name: name.trim(), type, opening: actual }] });
    onClose();
  }}>
    <Field label="Нэр">{(id) => <input id={id} maxLength={40} value={name} placeholder="Жишээ нь: цалингийн карт" onChange={(e) => setName(e.target.value)} />}</Field>
    <Field label="Төрөл">{(id) => <select id={id} value={type} onChange={(e) => setType(e.target.value as AccountType)}>{Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
    <MoneyField label="Одоогийн үлдэгдэл" value={balance} onChange={setBalance} hint={account ? 'Банкны апптайгаа зөрвөл энд бодит дүнг бич. Гүйлгээ өөрчлөгдөхгүй.' : undefined} />
    <label className="check"><input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} /> Үлдэгдэл хасах</label>
    <div className="row"><button className="primary" disabled={!name.trim()}>Хадгалах</button>{canDelete && <button type="button" className="danger" onClick={() => { update((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== account.id) })); onClose(); }}>Дансыг устгах</button>}</div>
  </form></Modal>;
}
