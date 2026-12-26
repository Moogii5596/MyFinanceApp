'use client';
import Link from 'next/link';
import { useState } from 'react';
import { PayForm } from '@/components/PayForm';
import { PayoffChart } from '@/components/PayoffChart';
import { assess, DTI_LIMIT, type Assessment } from '@/lib/assess';
import { monthFromNow, toIcs, upcoming, type Due } from '@/lib/dates';
import { dueAmount } from '@/lib/engine';
import { duration, money, monthDay, monthYear, percent } from '@/lib/format';
import { LESSONS } from '@/lib/lessons';
import { demoState } from '@/lib/state';
import { download, update, useAppState } from '@/lib/store';
import type { AppState, Debt } from '@/lib/types';

export function Home() {
  const state = useAppState();
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  return state.onboarded ? <Dashboard state={state} /> : <Landing />;
}

function Landing() {
  return (
    <section className="landing">
      <h1>Хэзээ өргүй болохоо мэдэж ав</h1>
      <p className="lead">Банк, ББСБ, аппын зээл, хуваан төлөлтөө нэг дор оруул. Аль өрөө түрүүлж дарах, төлбөр хүрэхгүй бол яах талаар алхам алхмаар харуулна.</p>
      <div className="row"><Link className="button primary big" href="/start">Төлөвлөгөөгөө гаргах</Link><button className="big" onClick={() => update(() => demoState(new Date()))}>Жишээгээр үзэх</button></div>
      <svg className="stairs" viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden><path d="M0 14H110V50H215V84H330V112H440V146H560V176H680V206H800V220H0Z" /></svg>
      <ul className="promises">
        <li><b>Бүртгэл хэрэггүй</b>Мэдээлэл тань зөвхөн энэ төхөөрөмжид хадгалагдана.</li>
        <li><b>Зээл санал болгохгүй</b>Зээлийн зар, зуучлал байхгүй.</li>
        <li><b>Үнэгүй</b>Өрнөөс гарах төлөвлөгөөнд төлбөр авахгүй.</li>
      </ul>
    </section>
  );
}

function Hero({ a, today }: { a: Assessment; today: Date }) {
  if (a.path === 'free') return <section className="hero done"><h1>Та өргүй байна</h1><p>Бүртгэлтэй бүх өр дууссан. Өрөнд төлдөг байсан мөнгөө эхлээд жижиг нөөц болгоорой.</p><Link className="button" href="/learn">Нөөцийн хичээл</Link></section>;
  if (a.path === 'crisis') return (
    <section className="hero hard">
      {a.surplus < 0
        ? <><h1>Сард {money(-a.surplus)} хүрэхгүй байна</h1><p>Амьжиргааны зардлын дараа {money(a.available)} үлдэж байгаа ч {money(a.due)} төлөх ёстой. Энэ үед хурдан төлөх төлөвлөгөө биш, нөхцөлөө өөрчлөх нь эхний алхам.</p></>
        : <><h1>Одоогийн төлбөрөөр өр дуусахгүй байна</h1><p>Төлж чадах бүх мөнгөө гаргасан ч хүү нь илүү хурдан нэмэгдэж байна. Хүү, хугацаагаа өөрчлөх талаар зээлдүүлэгчтэйгээ ярих хэрэгтэй.</p></>}
      <Link className="button" href="/help">Яг юу хийхээ харах</Link>
    </section>
  );
  if (a.path === 'raise') return (
    <section className="hero hard"><h1>Сард {money(a.neededExtra!)} нэмбэл өр дуусна</h1><p>Одоогийн төлбөр хүүг гүйцэхгүй байна. Гэхдээ танд сард {money(a.surplus)} үлдэж байгаа тул нэмэх боломжтой.</p>
      <button onClick={() => update((s) => ({ ...s, profile: { ...s.profile, extra: a.neededExtra! } }))}>Төлөвлөгөөнд нэмэх</button></section>
  );
  return (
    <section className="hero">
      <h1><small>Та өргүй болох хугацаа</small>{monthYear(monthFromNow(a.plan.months, today))}</h1>
      <p>{duration(a.plan.months)} үлдлээ. Энэ хугацаанд {money(a.plan.totalInterest)} хүү төлнө.</p>
      <PayoffChart plan={a.plan} baseline={a.baseline} today={today} />
    </section>
  );
}

function Next({ a, state, onPay }: { a: Assessment; state: AppState; onPay: (d: Debt, amount?: number) => void }) {
  if (a.path === 'free' || a.path === 'crisis') return null;
  const target = a.order[0];
  return (
    <section className="next">
      <h2>Одоо хийх зүйл</h2>
      {a.path === 'catchup'
        ? <p>Эхлээд <b>{target.name}</b>-ийн хугацаа хэтэрсэн төлбөрийг цэгцэл. Зээлдүүлэгчээсээ хэтэрсэн дүн, алдангиа асуугаад төлөөрэй.</p>
        : <p>Өр бүрийн заавал төлөх дүнг төл. {a.extra > 0 ? <>Дээр нь <b>{target.name}</b> рүү {money(a.extra)} нэм.</> : <>Нэмж төлөх мөнгө гарвал <b>{target.name}</b> рүү чиглүүл.</>}</p>}
      <div className="row">
        <button className="primary" onClick={() => onPay(target, Math.min(dueAmount(target) + a.extra, target.balance + Math.round(target.balance * target.monthlyRate / 100)))}>{target.name}: төлбөр бүртгэх</button>
        {a.path === 'catchup' && <Link className="button" href="/help">Хүсэлтийн загвар</Link>}
      </div>
      {a.path === 'tight' && <p className="hint">{(a.dti ?? 0) > DTI_LIMIT ? `Орлогын ${percent(a.dti! * 100)} нь зээлийн төлбөрт явж байна.` : 'Төлбөр тань одоогоор багтаж байна.'} Хүндрэх шинж мэдрэгдвэл хоцрохоосоо өмнө <Link href="/help">нөхцөлөө өөрчлөх талаар ярьж</Link> болно.{state.profile.rolledOver && <> Зээлээр зээл дарахын оронд ч энэ нь дээр.</>}</p>}
    </section>
  );
}

const when = (d: Due) => (d.days < 0 ? `${-d.days} хоног өнгөрсөн, бүртгээгүй` : d.days === 0 ? 'Өнөөдөр' : d.days === 1 ? 'Маргааш' : `${d.days} хоногийн дараа`);

function Dashboard({ state }: { state: AppState }) {
  const [paying, setPaying] = useState<{ debt: Debt; amount?: number } | null>(null);
  const today = new Date();
  const a = assess(state);
  const dues = upcoming(state.debts, state.payments, today);
  const start = state.debts.reduce((s, d) => s + d.startBalance, 0);
  const cleared = Math.max(0, start - a.total);
  const wanted = a.path === 'crisis' || state.profile.rolledOver ? ['rollover', 'monthly-rate', 'fees', 'order', 'budget', 'buffer'] : a.path === 'free' ? ['buffer'] : ['order', 'monthly-rate', 'budget', 'fees', 'rollover', 'buffer'];
  const lesson = LESSONS.find((l) => l.id === wanted.find((id) => !state.readLessons.includes(id)));
  return (
    <>
      <Hero a={a} today={today} />
      <Next a={a} state={state} onPay={(debt, amount) => setPaying({ debt, amount })} />
      {a.active.length > 0 && (
        <dl className="figures">
          <div><dt>Нийт өр</dt><dd>{money(a.total)}</dd></div>
          <div><dt>Сард заавал төлөх</dt><dd>{money(a.due)}</dd></div>
          <div><dt>Орлогод эзлэх хувь</dt><dd>{a.dti === null ? '–' : percent(a.dti * 100)}</dd><small>Банкны зээлийн дээд хязгаар 45% (2026.01)</small></div>
        </dl>
      )}
      {start > 0 && cleared > 0 && (
        <section><h2>Таны явц</h2><p>Үндсэн өрөөс <b>{money(cleared)}</b> дарлаа.</p>
          <div className="meter" role="progressbar" aria-label="Дарсан өр" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((cleared / start) * 100)}><i style={{ width: `${(cleared / start) * 100}%` }} /></div></section>
      )}
      {dues.length > 0 && (
        <section>
          <div className="head"><h2>Ойрын төлбөр</h2><button className="quiet" onClick={() => download('orgui-tolbor.ics', toIcs(dues, new Date()), 'text/calendar;charset=utf-8')}>Календарьт нэмэх</button></div>
          <ul className="lines">{dues.map((d) => (
            <li key={d.debt.id}>
              <span><b>{d.debt.name}</b><small className={d.days < 0 ? 'late' : ''}>{monthDay(d.date)} · {when(d)}</small></span>
              <span className="amount">{money(dueAmount(d.debt))}</span>
              <button onClick={() => setPaying({ debt: d.debt })} aria-label={`${d.debt.name}: төлсөн гэж бүртгэх`}>Төлсөн</button>
            </li>))}
          </ul>
        </section>
      )}
      {lesson && <section className="lesson-tease"><h2>{lesson.title}</h2><p>{lesson.intro}</p><Link href={`/learn#${lesson.id}`}>{lesson.minutes} минутад унших</Link></section>}
      {paying && <PayForm debt={paying.debt} suggested={paying.amount} state={state} onClose={() => setPaying(null)} />}
    </>
  );
}
