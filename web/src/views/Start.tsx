'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DebtForm } from '@/components/DebtForm';
import { Choice, MoneyField } from '@/components/fields';
import { totalMin } from '@/lib/engine';
import { money } from '@/lib/format';
import { emptyState, removeDebt } from '@/lib/state';
import { update, useAppState } from '@/lib/store';
import type { AppState, Profile } from '@/lib/types';

export function Start() {
  const state = useAppState();
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  return <Wizard state={state} />;
}

function Wizard({ state }: { state: AppState }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [adding, setAdding] = useState(state.debts.length === 0);
  const [error, setError] = useState('');
  const p = state.profile;
  const set = (x: Partial<Profile>) => update((s) => ({ ...s, profile: { ...s.profile, ...x } }));
  const go = (n: number) => { setError(''); setStep(n); window.scrollTo(0, 0); };

  function finish() {
    update((s) => {
      const surplus = s.profile.income - s.profile.essentials - totalMin(s.debts);
      // Үлдсэн мөнгийг бүтнээр нь биш, талыг нь санал болгоно.
      const extra = s.profile.extra || Math.max(0, Math.floor(surplus / 2 / 10_000) * 10_000);
      return { ...s, onboarded: true, profile: { ...s.profile, extra } };
    });
    router.push('/');
  }

  return (
    <section className="wizard">
      <p className="step">{step}/3 алхам</p>
      {step === 1 && (
        <div className="stack">
          <h1>Одоо ямар байна?</h1>
          <Choice legend="Зээлийн төлбөрөө төлж чадаж байна уу?" value={p.situation} onChange={(situation) => set({ situation })} options={[
            { value: 'ok', label: 'Цагтаа төлж байна', note: 'Хурдан дуусгах арга хайж байна' },
            { value: 'hard', label: 'Төлж байгаа ч хүнд байна', note: 'Сар бүр арай ядан хүргэж байна' },
            { value: 'late', label: 'Зарим төлбөр хоцорсон', note: 'Дараагийн алхмаа мэдмээр байна' },
          ]} />
          <label className="check"><input type="checkbox" checked={p.rolledOver} onChange={(e) => set({ rolledOver: e.target.checked })} /> Сүүлийн 3 сард зээл төлөхийн тулд дахин зээл авсан эсвэл сунгасан</label>
          <div className="row"><button className="primary big" onClick={() => go(2)}>Үргэлжлүүлэх</button></div>
        </div>
      )}
      {step === 2 && (
        <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); if (p.income > 0 && p.essentials > 0) go(3); else setError('Сарын орлого, амьжиргааны зардлаа оруулна уу. Ойролцоо дүн байж болно.'); }}>
          <h1>Сард хэдэн төгрөг орж, гардаг вэ?</h1>
          <MoneyField label="Гарт авдаг сарын орлого" value={p.income} onChange={(income) => set({ income })} hint="Орлого тогтмол биш бол сүүлийн 3 сарын хамгийн багыг нь ав." />
          <MoneyField label="Амьжиргааны зайлшгүй зардал" value={p.essentials} onChange={(essentials) => set({ essentials })} hint="Хоол, байр, унаа, эм, хүүхдийн зардал. Зээлийн төлбөрөө энд бүү оруул." />
          {error && <p className="notice warn" role="alert">{error}</p>}
          <div className="row"><button className="primary big">Үргэлжлүүлэх</button><button type="button" className="big" onClick={() => go(1)}>Буцах</button></div>
        </form>
      )}
      {step === 3 && (
        <div className="stack">
          <h1>Өрүүдээ нэг нэгээр нь оруул</h1>
          <p>Найз, гэр бүлээсээ зээлсэн мөнгө, утасны хуваан төлөлтөө ч оруулаарай.{p.situation === 'late' && ' Хоцорсон өр дээрээ "Төлбөрийн хугацаа хэтэрсэн" гэж тэмдэглээрэй.'}</p>
          {state.debts.length > 0 && <ul className="lines">{state.debts.map((d) => (
            <li key={d.id}><span><b>{d.name}</b><small>Сард {money(d.minPayment)}</small></span><span className="amount">{money(d.balance)}</span><button className="quiet" onClick={() => update((s) => removeDebt(s, d.id))} aria-label={`${d.name} хасах`}>Хасах</button></li>))}</ul>}
          {adding
            ? <div className="panel"><DebtForm key={state.debts.length} saveLabel="Өр нэмэх" onCancel={state.debts.length ? () => setAdding(false) : undefined} onSave={(d) => { update((s) => ({ ...s, debts: [...s.debts, d] })); setAdding(false); }} /></div>
            : <div><button onClick={() => setAdding(true)}>{state.debts.length ? 'Дахин өр нэмэх' : 'Өр нэмэх'}</button></div>}
          <div className="row">
            {state.debts.length > 0 && !adding && <button className="primary big" onClick={finish}>Төлөвлөгөөгөө харах</button>}
            <button className="big" onClick={() => go(2)}>Буцах</button>
          </div>
        </div>
      )}
      {!state.onboarded && (state.debts.length > 0 || p.income > 0) && <button className="link reset" onClick={() => { update(emptyState); setAdding(true); go(1); }}>Оруулснаа арилгаад дахин эхлэх</button>}
    </section>
  );
}
