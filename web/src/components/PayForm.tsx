'use client';
import { useState } from 'react';
import { estimateBalance, iso } from '@/lib/dates';
import { dueAmount } from '@/lib/engine';
import { recordPayment } from '@/lib/state';
import { newId, update } from '@/lib/store';
import type { AppState, Debt } from '@/lib/types';
import { Field, Modal, MoneyField } from './fields';

export function PayForm({ debt, state, suggested, onClose }: { debt: Debt; state: AppState; suggested?: number; onClose: () => void }) {
  const today = iso(new Date());
  const [amount, setAmount] = useState(suggested ?? dueAmount(debt));
  const [date, setDate] = useState(today);
  const [edited, setEdited] = useState<number | null>(null);
  const [stillOverdue, setStillOverdue] = useState(false);
  const balanceAfter = edited ?? estimateBalance(debt, state.payments, amount, date);
  const valid = amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
  return (
    <Modal title={`${debt.name}: төлбөр бүртгэх`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        update((s) => recordPayment(s, debt.id, { id: newId(), amount, date, balanceAfter, stillOverdue }));
        onClose();
      }}>
        <div className="two">
          <MoneyField label="Төлсөн дүн" value={amount} onChange={setAmount} />
          <Field label="Төлсөн өдөр">{(id) => <input id={id} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        </div>
        <MoneyField label="Төлсний дараах үлдэгдэл" value={balanceAfter} onChange={setEdited} hint="Тооцоолсон дүн. Банк эсвэл зээлийн аппынхаа үлдэгдэлтэй тулгаж засаарай." />
        {debt.overdue && <label className="check"><input type="checkbox" checked={stillOverdue} onChange={(e) => setStillOverdue(e.target.checked)} /> Хугацаа хэтэрсэн төлбөр үлдсэн хэвээр</label>}
        <button className="primary" disabled={!valid}>Төлбөр бүртгэх</button>
      </form>
    </Modal>
  );
}
