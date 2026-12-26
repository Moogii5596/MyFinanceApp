'use client';
import Link from 'next/link';
import { DTI_LIMIT, type Assessment } from '@/lib/assess';
import { monthFromNow } from '@/lib/dates';
import { dueAmount } from '@/lib/engine';
import { duration, money, monthYear, percent } from '@/lib/format';
import { update } from '@/lib/store';
import type { Debt } from '@/lib/types';

export function DebtHero({ a }: { a: Assessment }) {
  const today = new Date();
  if (a.path === 'free') return <section className="hero done"><h2>Та өргүй байна</h2><p>Бүртгэлтэй бүх өр дууссан. Өрөнд төлдөг байсан мөнгөө эхлээд жижиг нөөц болгоорой.</p><Link className="button" href="/goals">Нөөцийн зорилго тавих</Link></section>;
  if (a.path === 'crisis') return (
    <section className="hero hard">
      {a.surplus < 0
        ? <><h2>Сард {money(-a.surplus)} хүрэхгүй байна</h2><p>Амьжиргааны зардлын дараа {money(a.available)} үлдэж байгаа ч {money(a.due)} төлөх ёстой. Энэ үед хурдан төлөх төлөвлөгөө биш, нөхцөлөө өөрчлөх нь эхний алхам.</p></>
        : <><h2>Одоогийн төлбөрөөр өр дуусахгүй байна</h2><p>Төлж чадах бүх мөнгөө гаргасан ч хүү нь илүү хурдан нэмэгдэж байна. Хүү, хугацаагаа өөрчлөх талаар зээлдүүлэгчтэйгээ ярих хэрэгтэй.</p></>}
      <Link className="button" href="/help">Яг юу хийхээ харах</Link>
    </section>
  );
  if (a.path === 'raise') return (
    <section className="hero hard"><h2>Сард {money(a.neededExtra!)} нэмбэл өр дуусна</h2><p>Одоогийн төлбөр хүүг гүйцэхгүй байна. Гэхдээ танд сард {money(a.surplus)} үлдэж байгаа тул нэмэх боломжтой.</p>
      <button onClick={() => update((s) => ({ ...s, profile: { ...s.profile, extra: a.neededExtra! } }))}>Төлөвлөгөөнд нэмэх</button></section>
  );
  return (
    <section className="hero">
      <h2><small>Та өргүй болох хугацаа</small>{monthYear(monthFromNow(a.plan.months, today))}</h2>
      <p>{duration(a.plan.months)} үлдлээ. Энэ хугацаанд {money(a.plan.totalInterest)} хүү төлнө.</p>
      <Link className="button" href="/plan">Төлөвлөгөөг харах</Link>
    </section>
  );
}

export function DebtNext({ a, rolledOver, onPay }: { a: Assessment; rolledOver: boolean; onPay: (d: Debt, amount?: number) => void }) {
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
      {a.path === 'tight' && <p className="hint">{(a.dti ?? 0) > DTI_LIMIT ? `Орлогын ${percent(a.dti! * 100)} нь зээлийн төлбөрт явж байна.` : 'Төлбөр тань одоогоор багтаж байна.'} Хүндрэх шинж мэдрэгдвэл хоцрохоосоо өмнө <Link href="/help">нөхцөлөө өөрчлөх талаар ярьж</Link> болно.{rolledOver && <> Зээлээр зээл дарахын оронд ч энэ нь дээр.</>}</p>}
    </section>
  );
}

