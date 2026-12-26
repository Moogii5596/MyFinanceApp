'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAppState, useProblem, wipe } from '@/lib/store';
import { startSync, useSync } from '@/lib/sync';
import type { AppState } from '@/lib/types';

const NAV = [['/', 'Нүүр'], ['/transactions', 'Гүйлгээ'], ['/budget', 'Төсөв'], ['/goals', 'Зорилго'], ['/tools', 'Хэрэгсэл']] as const;
const TOOLS = ['/debts', '/plan', '/check', '/help', '/report', '/accounts', '/learn'];
const DEBT = [['/debts', 'Өрүүд'], ['/plan', 'Төлөвлөгөө'], ['/check', 'Зээл шалгах'], ['/help', 'Төлбөр хүрэхгүй бол']] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, '') || '/';
  const state = useAppState();
  const problem = useProblem();
  const sync = useSync();
  useEffect(startSync, []);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  const nav = state?.onboarded && path !== '/start';
  return (
    <div className={nav ? 'app with-nav' : 'app'}>
      <a className="skip" href="#main">Үндсэн хэсэг рүү</a>
      <header>
        <Link href="/" className="brand"><svg viewBox="0 0 32 32" aria-hidden><path d="M4 25h7v-6h6v-6h6V7h5" /></svg>Миний санхүү</Link>
        {nav && <nav aria-label="Үндсэн цэс">{NAV.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : href === '/tools' && TOOLS.includes(path) ? 'true' : undefined}>{label}</Link>)}</nav>}
        <Link href="/settings" className="gear" aria-current={path === '/settings' ? 'page' : undefined}>Тохиргоо</Link>
      </header>
      {state?.demo && <div className="banner"><span>Энэ бол зохиомол жишээ.</span><Link href="/start" onClick={() => wipe()}>Өөрийнхөөрөө эхлэх</Link></div>}
      {sync?.phase === 'expired' && path !== '/account' && <div className="banner warn" role="alert"><span>Мэдээлэл бүртгэлд хадгалагдахгүй байна.</span><Link href="/account">Дахин нэвтрэх</Link></div>}
      {problem === 'save' && <div className="banner warn" role="alert">Хөтөч мэдээлэл хадгалахыг зөвшөөрөхгүй байна. Хуудсыг хаавал оруулсан зүйл устана.</div>}
      {problem === 'corrupt' && <div className="banner warn" role="alert">Хадгалсан мэдээллийг уншиж чадсангүй. Нөөц файл байвал Тохиргооноос сэргээгээрэй.</div>}
      <main id="main">{DEBT.some(([h]) => h === path) && <div className="subnav" role="navigation" aria-label="Өрийн хэрэгсэл">{DEBT.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</div>}{children}</main>
      <footer>Тооцоо нь таны оруулсан мэдээлэлд үндэслэсэн баримжаа бөгөөд хууль, санхүүгийн мэргэжлийн зөвлөгөөг орлохгүй.</footer>
    </div>
  );
}

/** Мэдээлэл ачаалагдсаны дараа, асуулга бөглөсөн хэрэглэгчид л агуулгыг харуулна. */
export function Ready({ children }: { children: (s: AppState) => ReactNode }) {
  const state = useAppState();
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  if (!state.onboarded) return (
    <section className="empty"><h1>Эхлээд мөнгөө нэг дор харъя</h1><p>Орлого, зардал, дансны үлдэгдлээ оруулахад энэ хэсэг таны тоогоор ажиллана.</p><Link className="button primary" href="/start">Эхлэх</Link></section>
  );
  return children(state);
}
