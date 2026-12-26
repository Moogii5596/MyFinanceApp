'use client';
import Link from 'next/link';
import { useState } from 'react';
import { DecimalField, MoneyField } from '@/components/fields';
import { assess, DTI_LIMIT } from '@/lib/assess';
import { extensionCost, loanCost, loanImpact } from '@/lib/loan';
import { duration, durationBy, money, percent } from '@/lib/format';
import { useAppState } from '@/lib/store';
import type { AppState } from '@/lib/types';

export function Check() {
  const state = useAppState();
  const [mode, setMode] = useState<'loan' | 'extend'>('loan');
  return (
    <>
      <h1>Зээл авахаасаа өмнө шалга</h1>
      <div className="tabs" role="group" aria-label="Тооцооны төрөл"><button aria-pressed={mode === 'loan'} onClick={() => setMode('loan')}>Шинэ зээл</button><button aria-pressed={mode === 'extend'} onClick={() => setMode('extend')}>Сунгалт</button></div>
      {mode === 'loan' ? <Loan state={state} /> : <Extend />}
    </>
  );
}

function Loan({ state }: { state: AppState | null }) {
  const [amount, setAmount] = useState(0);
  const [months, setMonths] = useState(0);
  const [monthlyRate, setRate] = useState(0);
  const [feePercent, setFee] = useState(0);
  const input = { amount, months, monthlyRate, feePercent };
  const cost = months <= 360 && monthlyRate <= 100 ? loanCost(input) : null;
  const a = state?.onboarded ? assess(state) : null;
  const impact = cost && a && state ? loanImpact(a.active, input, cost, { available: a.available, income: state.profile.income, extra: a.extra, strategy: state.profile.strategy }) : null;
  return (
    <div className="split">
      <div className="panel stack">
        <MoneyField label="Зээлийн дүн" value={amount} onChange={setAmount} />
        <DecimalField label="Хугацаа" unit="сар" value={months} onChange={setMonths} />
        <DecimalField label="Сарын хүү" unit="%" value={monthlyRate} onChange={setRate} hint="Жилийн хүү мэдэж байвал 12-т хуваана." />
        <DecimalField label="Урьдчилж суутгах шимтгэл" unit="%" value={feePercent} onChange={setFee} hint="Байхгүй бол хоосон үлдээнэ." />
      </div>
      <div aria-live="polite">
        {!cost ? <p className="placeholder">Дүн, хугацаа, хүүг оруулахад зээлийн бодит өртөг энд гарна.</p> : <>
          <p className="verdict"><small>Гарт авах мөнгөнөөсөө илүү төлөх дүн</small>{money(cost.cost)}</p>
          <dl className="rows">
            <div><dt>Гарт авах</dt><dd>{money(cost.received)}</dd></div>
            <div><dt>Нийт буцааж төлөх</dt><dd>{money(cost.totalRepay)}</dd></div>
            <div><dt>Сарын төлбөр</dt><dd>{money(cost.payment)}</dd></div>
            <div><dt>Шимтгэл орсон бодит сарын хүү</dt><dd>{percent(cost.effectiveMonthly, 2)}</dd></div>
          </dl>
          {impact ? <Impact impact={impact} /> : <p className="notice">Өрөө бүртгэвэл энэ зээл төлөвлөгөөг тань хэрхэн өөрчлөхийг харуулна. <Link href="/start">Эхлэх</Link></p>}
        </>}
      </div>
    </div>
  );
}

function Impact({ impact: i }: { impact: ReturnType<typeof loanImpact> }) {
  if (!i.affordable) return <div className="notice warn"><b>Энэ төлбөр таны сарын мөнгөнд багтахгүй.</b> Авбал зайлшгүй зардлаасаа хасах эсвэл дахин зээлдэх эрсдэлтэй. <Link href="/help">Оронд нь одоогийн төлбөрөө бууруулах талаар ярь</Link></div>;
  return (
    <div className={`notice ${(i.dti ?? 0) > DTI_LIMIT || i.delay === null ? 'warn' : ''}`}>
      <b>{i.delay === null ? 'Энэ зээлтэй бол өр дуусах тооцоо гарахгүй байна.' : i.before === 0 ? `Та ${duration(i.after!)} өртэй болно.` : i.delay > 0 ? `Өргүй болох хугацаа ${durationBy(i.delay)} хойшилно.` : 'Өргүй болох хугацаа өөрчлөгдөхгүй ч нийт төлөх дүн өснө.'}</b>
      {i.dti !== null && ` Орлогын ${percent(i.dti * 100)} нь зээлийн төлбөрт явна.`}
    </div>
  );
}

function Extend() {
  const [amount, setAmount] = useState(0);
  const [fee, setFee] = useState(0);
  const [times, setTimes] = useState(0);
  const ok = amount > 0 && fee > 0 && times >= 1 && times <= 1000;
  const r = extensionCost(amount, fee, Math.floor(times));
  return (
    <div className="split">
      <div className="panel stack">
        <MoneyField label="Үндсэн өр" value={amount} onChange={setAmount} />
        <MoneyField label="Нэг удаа сунгахад төлөх дүн" value={fee} onChange={setFee} />
        <DecimalField label="Хэдэн удаа сунгах" unit="удаа" value={times} onChange={setTimes} />
      </div>
      <div aria-live="polite">
        {!ok ? <p className="placeholder">Сунгалтын дүнгээ оруулахад нийт зардал энд гарна.</p> : <>
          <p className="verdict"><small>Сунгалтад төлөх нийт дүн</small>{money(r.paid)}</p>
          <p>Энэ нь үндсэн өрийн {percent(r.percent)}. Сунгах төлбөр үндсэн өрөөс хасагддаггүй бол та <b>{money(r.stillOwed)}</b> өртэй хэвээр үлдэнэ.</p>
          <div className="notice"><b>Сунгахаасаа өмнө:</b> мөнгө чинь үндсэн өрөөс хасагдах эсэхийг асуу. Хасагдахгүй бол <Link href="/help">хэсэгчлэн төлөх хүсэлт</Link> гарга.</div>
        </>}
      </div>
    </div>
  );
}
