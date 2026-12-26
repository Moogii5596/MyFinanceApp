'use client';
import { useState } from 'react';
import { iso } from '@/lib/dates';
import { monthInterest } from '@/lib/engine';
import { money } from '@/lib/format';
import { newId } from '@/lib/store';
import { DEBT_TYPES, type Debt, type DebtType } from '@/lib/types';
import { DecimalField, Field, MoneyField } from './fields';

export function DebtForm({ debt, onSave, onCancel, saveLabel = 'Хадгалах' }: { debt?: Debt; onSave: (d: Debt) => void; onCancel?: () => void; saveLabel?: string }) {
  const [f, setF] = useState(() => debt ?? { id: newId(), name: '', type: 'app' as DebtType, balance: 0, startBalance: 0, monthlyRate: 0, minPayment: 0, dueDay: 1, overdue: false, createdAt: iso(new Date()) });
  const [yearly, setYearly] = useState(false);
  const [rate, setRate] = useState(f.monthlyRate);
  const [error, setError] = useState('');
  const set = (p: Partial<Debt>) => setF((x) => ({ ...x, ...p }));
  const monthlyRate = yearly ? rate / 12 : rate;
  const interest = monthInterest(f.balance, monthlyRate);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.balance) return setError('Одоо төлөх үлдэгдлээ оруулна уу.');
    if (monthlyRate > 100) return setError('Сарын хүү 100%-иас их байна. Тоогоо шалгана уу.');
    if (!f.minPayment && f.type !== 'person') return setError('Сард төлөх дүнгээ оруулна уу. Гэрээ эсвэл апп дээрээ харж болно.');
    onSave({ ...f, name: f.name.trim() || DEBT_TYPES[f.type], monthlyRate, startBalance: debt ? Math.max(debt.startBalance, f.balance) : f.balance });
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <div className="two">
        <Field label="Өрийн төрөл">{(id) => (
          <select id={id} value={f.type} onChange={(e) => set({ type: e.target.value as DebtType })}>
            {Object.entries(DEBT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>)}
        </Field>
        <Field label="Нэр">{(id) => <input id={id} maxLength={60} value={f.name} placeholder={DEBT_TYPES[f.type]} onChange={(e) => set({ name: e.target.value })} />}</Field>
      </div>
      <MoneyField label="Одоогийн үлдэгдэл" value={f.balance} onChange={(balance) => set({ balance })} />
      <div className="two">
        <DecimalField label={yearly ? 'Жилийн хүү' : 'Сарын хүү'} unit="%" value={rate} onChange={setRate}
          hint={<button type="button" className="link" onClick={() => { setYearly(!yearly); setRate(+(yearly ? rate / 12 : rate * 12).toFixed(4)); }}>{yearly ? 'Сарын хүүгээр оруулах' : 'Жилийн хүүгээр оруулах'}</button>} />
        <MoneyField label="Сард төлөх дүн" value={f.minPayment} onChange={(minPayment) => set({ minPayment })} hint={f.type === 'person' ? 'Тогтсон дүнгүй бол хоосон үлдээнэ.' : undefined} />
      </div>
      <Field label="Сар бүр төлөх өдөр">{(id) => (
        <select id={id} value={f.dueDay} onChange={(e) => set({ dueDay: Number(e.target.value) })}>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}-ний өдөр</option>)}
        </select>)}
      </Field>
      <label className="check"><input type="checkbox" checked={f.overdue} onChange={(e) => set({ overdue: e.target.checked })} /> Төлбөрийн хугацаа хэтэрсэн</label>
      {f.minPayment > 0 && interest >= f.minPayment && <p className="notice warn">Сард {money(interest)} хүү нэмэгдэж байгаа тул {money(f.minPayment)} төлөхөд үлдэгдэл буурахгүй. Хүү, төлөх дүнгээ гэрээнээсээ шалгаарай.</p>}
      {error && <p className="notice warn" role="alert">{error}</p>}
      <div className="row">
        <button className="primary">{saveLabel}</button>
        {onCancel && <button type="button" onClick={onCancel}>Болих</button>}
      </div>
    </form>
  );
}
