'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAppState, useProblem, wipe } from '@/lib/store';
import type { AppState } from '@/lib/types';

const NAV = [['/', 'Нүүр'], ['/debts', 'Өрүүд'], ['/plan', 'Төлөвлөгөө'], ['/check', 'Зээл шалгах'], ['/learn', 'Хичээл']] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, '') || '/';
  const state = useAppState();
  const problem = useProblem();
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  const nav = state?.onboarded && path !== '/start';
  return (
    <div className={nav ? 'app with-nav' : 'app'}>
      <a className="skip" href="#main">Үндсэн хэсэг рүү</a>
      <header>
        <Link href="/" className="brand"><svg viewBox="0 0 32 32" aria-hidden><path d="M4 7h7v6h6v6h6v6h5" /></svg>Өргүй</Link>
        {nav && <nav aria-label="Үндсэн цэс">{NAV.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</nav>}
        <Link href="/settings" className="gear" aria-current={path === '/settings' ? 'page' : undefined}>Тохиргоо</Link>
      </header>
      {state?.demo && <div className="banner"><span>Энэ бол зохиомол жишээ.</span><Link href="/start" onClick={() => wipe()}>Өөрийнхөөрөө эхлэх</Link></div>}
      {problem === 'save' && <div className="banner warn" role="alert">Хөтөч мэдээлэл хадгалахыг зөвшөөрөхгүй байна. Хуудсыг хаавал оруулсан зүйл устана.</div>}
      {problem === 'corrupt' && <div className="banner warn" role="alert">Хадгалсан мэдээллийг уншиж чадсангүй. Нөөц файл байвал Тохиргооноос сэргээгээрэй.</div>}
      <main id="main">{children}</main>
      <footer>Тооцоо нь таны оруулсан мэдээлэлд үндэслэсэн баримжаа бөгөөд хууль, санхүүгийн мэргэжлийн зөвлөгөөг орлохгүй.</footer>
    </div>
  );
}

/** Мэдээлэл ачаалагдсаны дараа, асуулга бөглөсөн хэрэглэгчид л агуулгыг харуулна. */
export function Ready({ children }: { children: (s: AppState) => ReactNode }) {
  const state = useAppState();
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  if (!state.onboarded) return (
    <section className="empty"><h1>Эхлээд өрийн зургаа гаргая</h1><p>Орлого, зардал, өрөө оруулахад энэ хэсэг таны тоогоор ажиллана.</p><Link className="button primary" href="/start">Эхлэх</Link></section>
  );
  return children(state);
}
