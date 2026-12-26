'use client';
import Link from 'next/link';
import { Choice } from '@/components/fields';
import { PayoffChart } from '@/components/PayoffChart';
import { Ready } from '@/components/Shell';
import { assess } from '@/lib/assess';
import { monthFromNow } from '@/lib/dates';
import { simulate } from '@/lib/engine';
import { duration, durationBy, money, monthYear } from '@/lib/format';
import { update } from '@/lib/store';
import type { AppState, Profile, Strategy } from '@/lib/types';

export function Plan() { return <Ready>{(s) => <Body state={s} />}</Ready>; }

function Body({ state }: { state: AppState }) {
  const today = new Date();
  const a = assess(state);
  const set = (p: Partial<Profile>) => update((s) => ({ ...s, profile: { ...s.profile, ...p } }));
  if (a.path === 'free') return <section className="empty"><h1>Төлөвлөх өр алга</h1><p>Өр нэмбэл энд дарах дараалал, хугацаа гарна.</p><Link className="button primary" href="/debts">Өрүүд рүү очих</Link></section>;
  if (a.path === 'crisis') return (
    <section className="empty"><h1>Одоохондоо төлөвлөгөө биелэхгүй</h1><p>{a.surplus < 0 ? `Сард ${money(-a.surplus)} дутуу байгаа тул` : 'Хүү төлбөрөөс хурдан өсөж байгаа тул'} биелэхгүй огноо харуулахгүй. Эхлээд зээлийн нөхцөлөө өөрчилж, дараа нь эндээс төлөвлөгөөгөө гаргаарай.</p><Link className="button primary" href="/help">Юу хийхээ харах</Link></section>
  );
  const room = Math.floor(a.surplus / 10_000) * 10_000;
  const sliderMax = Math.max(room, a.extra);
  const base = simulate(a.active, { strategy: state.profile.strategy });
  const option = (strategy: Strategy) => simulate(a.active, { extra: a.extra, strategy });
  const note = (s: Strategy) => { const r = option(s); return r.feasible ? `${duration(r.months)}, хүү ${money(r.totalInterest)}` : 'Энэ дүнгээр дуусахгүй'; };
  return (
    <>
      <h1>Өрнөөс гарах төлөвлөгөө</h1>
      <section className="hero">
        {a.plan.feasible
          ? <><h2><small>Та өргүй болох хугацаа</small>{monthYear(monthFromNow(a.plan.months, today))}</h2><PayoffChart plan={a.plan} baseline={a.baseline} today={today} /></>
          : <><h2>Дуусгахын тулд сард дор хаяж {money(a.neededExtra!)} нэмэх хэрэгтэй</h2><p>Доорх дүнг өсгөж үзээрэй.</p></>}
      </section>
      <section>
        <h2>Сард нэмж төлөх дүн</h2>
        {sliderMax > 0 ? <>
          <div className="slider"><output htmlFor="extra">{money(a.extra)}</output><input id="extra" type="range" aria-label="Сард нэмж төлөх дүн" aria-valuetext={money(a.extra)} min={0} max={sliderMax} step={sliderMax < 10_000 ? 1000 : 10_000} value={a.extra} onChange={(e) => set({ extra: Number(e.target.value) })} /></div>
          <p className="hint">Амьжиргаа, заавал төлөх төлбөрийн дараа сард {money(a.surplus)} үлдэнэ. Бүгдийг нь өрөнд өгөхгүй, жаахныг нөөцөлсөн нь дээр.</p>
          {a.extra > 0 && a.plan.feasible && (base.feasible
            ? <p className="notice good">{base.months > a.plan.months ? `${durationBy(base.months - a.plan.months)} эрт дуусаж, ` : ''}хүүнээс {money(Math.max(0, base.totalInterest - a.plan.totalInterest))} хэмнэнэ.</p>
            : <p className="notice good">Энэ нэмэлтгүйгээр өр дуусахгүй байсан. Одоо дуусах хугацаа: {duration(a.plan.months)}.</p>)}
        </> : <p>Одоогоор нэмж төлөх мөнгө үлдэхгүй байна. Зардал эсвэл төлбөрийн нөхцөлөө багасгавал энд сонголт нээгдэнэ.</p>}
      </section>
      <section><Choice legend="Илүү мөнгөө аль өрөөс эхлэх вэ?" value={state.profile.strategy} onChange={(strategy) => set({ strategy })} options={[
        { value: 'snowball', label: 'Хамгийн бага өрөөс', note: `Хурдан амжилт. ${note('snowball')}` },
        { value: 'avalanche', label: 'Хамгийн өндөр хүүтэйгээс', note: `Ихэвчлэн хүү хэмнэнэ. ${note('avalanche')}` },
      ]} />{a.overdue.length > 0 && <p className="hint">Хугацаа хэтэрсэн өрийг аль ч аргад хамгийн түрүүнд тавьсан.</p>}</section>
      {a.plan.feasible && <section><h2>Дарах дараалал</h2>
        <ol className="order">{[...a.plan.payoffs].sort((x, y) => x.month - y.month).map((p) => { const d = a.active.find((x) => x.id === p.debtId)!; return <li key={p.debtId}><span><b>{d.name}</b><small>{money(d.balance)}</small></span><span>{monthYear(monthFromNow(p.month, today))}</span></li>; })}</ol>
        <p className="hint">Нэг өр дуусахад түүний сарын төлбөрийг дараагийн өрд нэмж тооцсон. Хүү, төлбөр өөрчлөгдөхгүй, шинэ алданги, зээл нэмэгдэхгүй гэж үзсэн.</p></section>}
    </>
  );
}
