'use client';
import Link from 'next/link';
import { useState } from 'react';
import { PayForm } from '@/components/PayForm';
import { TxForm } from '@/components/TxForm';
import { assess } from '@/lib/assess';
import { monthFromNow, toIcs } from '@/lib/dates';
import { money, monthDay, monthYear, percent } from '@/lib/format';
import { LESSONS } from '@/lib/lessons';
import { bills, budgetRows, freeMoney, goalSaved, monthOf, monthTotals, type Bill } from '@/lib/money';
import { demoState } from '@/lib/state';
import { download, update, useAppState } from '@/lib/store';
import { useSync } from '@/lib/sync';
import type { AppState } from '@/lib/types';
import { TxList } from './Transactions';

export function Home() {
  const state = useAppState();
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  return state.onboarded ? <Dashboard state={state} /> : <Landing />;
}

function Landing() {
  const sync = useSync();
  return (
    <section className="landing">
      <h1>Мөнгө чинь хаашаа явдгийг мэдэж ав</h1>
      <p className="lead">Орлого, зарлага, төсөв, хуримтлал, өрөө нэг дор хөтөл. Өнөөдөр хэдийг санаа зоволтгүй зарцуулж болохыг харуулна.</p>
      <div className="row"><Link className="button primary big" href="/start">Эхлэх</Link><button className="big" onClick={() => update(() => demoState(new Date()))}>Жишээгээр үзэх</button></div>
      <p>{sync ? <><b>{sync.name}</b> нэрээр нэвтэрсэн.</> : <Link href="/account#login">Бүртгэлтэй бол нэвтрэх</Link>}</p>
      <svg className="stairs" viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden><path d="M0 206H120V176H240V146H360V112H470V84H585V50H690V14H800V220H0Z" /></svg>
      <ul className="promises">
        <li><b>Нууцлалтай</b>Бүртгэлгүй эхэлж болно. Бүртгүүлбэл мэдээлэл тань шифрлэгдэж хадгалагдана.</li>
        <li><b>Өртэй бол гарах зам</b>Аль өрөө түрүүлж дарах, хэзээ дуусахыг тооцоолно.</li>
        <li><b>Зээлийн заргүй</b>Зээл санал болгохгүй, зуучлахгүй.</li>
      </ul>
    </section>
  );
}

const when = (b: Bill) => (b.days < 0 ? `${-b.days} хоног өнгөрсөн, бүртгээгүй` : b.days === 0 ? 'Өнөөдөр' : b.days === 1 ? 'Маргааш' : `${b.days} хоногийн дараа`);

function Dashboard({ state }: { state: AppState }) {
  const [adding, setAdding] = useState<'income' | 'expense' | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const sync = useSync();
  const today = new Date(), month = monthOf(today);
  const f = freeMoney(state, today), t = monthTotals(state.txs, month), a = assess(state);
  const upcoming = bills(state, today);
  const watch = budgetRows(state, month).filter((r) => r.state !== 'ok').sort((x, y) => y.spent / y.limit - x.spent / x.limit);
  const order = a.path === 'crisis' || state.profile.rolledOver ? ['rollover', 'monthly-rate', 'fees'] : a.active.length ? ['track', 'order', 'monthly-rate'] : ['track', 'save-first'];
  const lesson = LESSONS.find((l) => order.includes(l.id) && !state.readLessons.includes(l.id)) ?? LESSONS.find((l) => !state.readLessons.includes(l.id));
  return (
    <>
      <section className={f.free < 0 ? 'hero hard' : 'hero'}>
        {f.free < 0
          ? <><h1><small>30 хоногт дутаж магадгүй</small>{money(-f.free)}</h1><p>Дансанд байгаа мөнгө үлдсэн төлбөр, зорилгод тусгаарласан дүнд хүрэхгүй байна. Ирэх орлогыг тооцоогүй.</p></>
          : <><h1><small>Чөлөөтэй мөнгө</small>{money(f.free)}</h1><p>Дараагийн 30 хоногийн төлбөр, зорилгоо хассан. Орлого ороогүй байхад өдөрт {money(f.perDay)} орчим.</p></>}
        <dl className="calc"><div><dt>Дансанд</dt><dd>{money(f.balance)}</dd></div><div><dt>30 хоногт төлөх</dt><dd>{f.toPay ? money(-f.toPay) : '0₮'}</dd></div><div><dt>Зорилгод</dt><dd>{f.reserved ? money(-f.reserved) : '0₮'}</dd></div></dl>
        <div className="row"><button className="solid" onClick={() => setAdding('expense')}>Зарлага нэмэх</button><button className="ghost" onClick={() => setAdding('income')}>Орлого нэмэх</button></div>
      </section>
      <dl className="figures"><div><dt>Энэ сарын орлого</dt><dd>{money(t.income)}</dd></div><div><dt>Энэ сарын зарлага</dt><dd>{money(t.expense)}</dd></div><div><dt>Зөрүү</dt><dd>{money(t.net)}</dd></div></dl>

      {watch.length > 0 && <section><div className="head"><h2>Анхаарах төсөв</h2><Link href="/budget">Бүх төсөв</Link></div><ul className="lines">{watch.slice(0, 3).map((r) => <li key={r.category.id}><span><b>{r.category.name}</b></span><span className="amount late">{r.left < 0 ? `${money(-r.left)} хэтэрсэн` : `${money(r.left)} үлдсэн`}</span></li>)}</ul></section>}

      {upcoming.length > 0 && (
        <section>
          <div className="head"><h2>Ойрын төлбөр, орлого</h2><button className="quiet" onClick={() => download('tolbor.ics', toIcs(upcoming.filter((b) => b.kind === 'expense'), new Date()), 'text/calendar;charset=utf-8')}>Календарьт нэмэх</button></div>
          <ul className="lines">{upcoming.slice(0, 6).map((b) => (
            <li key={b.id}><span><b>{b.name}</b><small className={b.days < 0 ? 'late' : ''}>{monthDay(b.date)} · {when(b)}</small></span><span className="amount">{b.kind === 'income' && '+'}{money(b.amount)}</span>
              <button onClick={() => setBill(b)} aria-label={`${b.name}: бүртгэх`}>{b.kind === 'income' ? 'Орсон' : 'Төлсөн'}</button></li>))}
          </ul>
        </section>
      )}

      {state.goals.length > 0 && <section><div className="head"><h2>Зорилго</h2><Link href="/goals">Бүгд</Link></div>{state.goals.slice(0, 2).map((g) => { const p = Math.min(100, Math.max(0, (goalSaved(g) / g.target) * 100)); return <div key={g.id} className="bar-row"><div><b>{g.name}</b><span>{money(goalSaved(g))} / {money(g.target)}</span></div><div className="meter" role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}><i style={{ width: `${p}%` }} /></div></div>; })}</section>}

      {a.active.length > 0 && <section className="next"><h2>Өр</h2><p>{a.path === 'crisis' ? (a.surplus < 0 ? <>Орлого, зардлаар бодоход сард <b>{money(-a.surplus)}</b> хүрэхгүй байна.</> : 'Одоогийн төлбөрөөр өр дуусахгүй байна.') : a.path === 'raise' ? <>Сард <b>{money(a.neededExtra!)}</b> нэмбэл өр дуусна.</> : <>Нийт <b>{money(a.total)}</b>. Төлөвлөгөөгөөр <b>{monthYear(monthFromNow(a.plan.months, today))}</b> гэхэд дуусна.</>}{a.dti !== null && ` Орлогын ${percent(a.dti * 100)} нь төлбөрт явдаг.`}</p><Link className="button" href={a.path === 'crisis' ? '/help' : '/debts'}>{a.path === 'crisis' ? 'Юу хийхээ харах' : 'Өрийн төлөвлөгөө'}</Link></section>}

      <section><div className="head"><h2>Сүүлийн гүйлгээ</h2><Link href="/transactions">Бүгд</Link></div>
        {state.txs.length ? <TxList state={state} txs={[...state.txs].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 5)} /> : <p>Одоогоор гүйлгээ алга. Өнөөдрийн зарлагаа бичээд эхлээрэй.</p>}</section>
      {sync === null && !state.demo && <section className="next"><h2>Мэдээллээ алдахаас хамгаалах</h2><p>Одоо мэдээлэл зөвхөн энэ төхөөрөмжид байна. Бүртгэл үүсгэвэл утсаа солиход ч үлдэнэ.</p><Link className="button" href="/account">Бүртгэл үүсгэх</Link></section>}
      {lesson && <section className="lesson-tease"><h2>{lesson.title}</h2><p>{lesson.intro}</p><Link href={`/learn#${lesson.id}`}>{lesson.minutes} минутад унших</Link></section>}

      {adding && <TxForm state={state} kind={adding} onClose={() => setAdding(null)} />}
      {bill?.debt && <PayForm debt={bill.debt} state={state} onClose={() => setBill(null)} />}
      {bill?.recurring && <TxForm state={state} bill={bill.recurring} onClose={() => setBill(null)} />}
    </>
  );
}
