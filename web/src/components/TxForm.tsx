'use client';
import { useState } from 'react';
import { iso } from '@/lib/dates';
import { DEBT_CATEGORY } from '@/lib/money';
import { newId, update } from '@/lib/store';
import type { AppState, Recurring, Tx } from '@/lib/types';
import { Field, Modal, MoneyField } from './fields';

const KINDS = [['expense', 'Зарлага'], ['income', 'Орлого'], ['transfer', 'Шилжүүлэг']] as const;

export function TxForm({ state, tx, bill, kind: initial = 'expense', onClose }: { state: AppState; tx?: Tx; bill?: Recurring; kind?: Tx['kind']; onClose: () => void }) {
  const today = iso(new Date());
  const last = state.txs.at(-1)?.accountId;
  const [kind, setKind] = useState<Tx['kind']>(tx?.kind ?? bill?.kind ?? initial);
  const [amount, setAmount] = useState(tx?.amount ?? bill?.amount ?? 0);
  const [categoryId, setCategory] = useState(tx?.categoryId ?? bill?.categoryId ?? '');
  const [accountId, setAccount] = useState(tx?.accountId ?? bill?.accountId ?? last ?? state.accounts[0]?.id ?? '');
  const [toId, setTo] = useState(tx?.toAccountId ?? state.accounts.find((a) => a.id !== accountId)?.id ?? '');
  const [date, setDate] = useState(tx?.date ?? today);
  const [note, setNote] = useState(tx?.note ?? bill?.name ?? '');
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState('');
  const recurringId = tx?.recurringId ?? bill?.id;
  const categories = state.categories.filter((c) => c.kind === kind && c.id !== DEBT_CATEGORY);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount) return setError('Дүнгээ оруулна уу.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return setError('Огноо өнөөдөр эсвэл түүнээс өмнө байх ёстой.');
    if (kind === 'transfer' ? !toId || toId === accountId : !categories.some((c) => c.id === categoryId)) return setError(kind === 'transfer' ? 'Хоёр өөр данс сонгоно уу.' : 'Ангиллаа сонгоно уу.');
    const id = tx?.id ?? newId();
    const base = { id, amount, date, accountId, note: note.trim() };
    const newRecurring: Recurring | null = repeat && kind !== 'transfer'
      ? { id: newId(), name: note.trim() || categories.find((c) => c.id === categoryId)!.name, kind, amount, categoryId, accountId, day: Number(date.slice(8)), createdAt: date } : null;
    const rid = newRecurring?.id ?? recurringId;
    const next: Tx = kind === 'transfer' ? { ...base, kind, toAccountId: toId } : { ...base, kind, categoryId, ...(rid && { recurringId: rid }) };
    update((s) => ({ ...s, txs: tx ? s.txs.map((t) => (t.id === id ? next : t)) : [...s.txs, next], recurring: newRecurring ? [...s.recurring, newRecurring] : s.recurring }));
    onClose();
  }
  const accounts = (id: string, value: string, set: (v: string) => void) => <select id={id} value={value} onChange={(e) => set(e.target.value)}>{state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>;

  return (
    <Modal title={tx ? 'Гүйлгээ засах' : bill ? bill.name : 'Гүйлгээ нэмэх'} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        {!bill && <div className="tabs full" role="group" aria-label="Төрөл">{KINDS.filter(([k]) => k !== 'transfer' || state.accounts.length > 1).map(([k, label]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setCategory(''); setError(''); }}>{label}</button>)}</div>}
        <MoneyField label="Дүн" value={amount} onChange={setAmount} autoFocus />
        {kind !== 'transfer' && <fieldset className="chips"><legend>Ангилал</legend>{categories.map((c) => <label key={c.id}><input type="radio" name="category" checked={categoryId === c.id} onChange={() => setCategory(c.id)} /><span>{c.name}</span></label>)}</fieldset>}
        <div className="two">
          <Field label={kind === 'transfer' ? 'Хаанаас' : 'Данс'}>{(id) => accounts(id, accountId, setAccount)}</Field>
          {kind === 'transfer' && <Field label="Хаашаа">{(id) => accounts(id, toId, setTo)}</Field>}
          <Field label="Огноо">{(id) => <input id={id} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        </div>
        <Field label="Тэмдэглэл">{(id) => <input id={id} maxLength={100} value={note} placeholder="Заавал биш" onChange={(e) => setNote(e.target.value)} />}</Field>
        {!recurringId && kind !== 'transfer' && <label className="check"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Сар бүр давтагддаг. Дараа сараас сануулна</label>}
        {error && <p className="notice warn" role="alert">{error}</p>}
        <div className="row"><button className="primary">Хадгалах</button>{tx && <button type="button" className="danger" onClick={() => { update((s) => ({ ...s, txs: s.txs.filter((t) => t.id !== tx.id) })); onClose(); }}>Гүйлгээг устгах</button>}</div>
      </form>
    </Modal>
  );
}
