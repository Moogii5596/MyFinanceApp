'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LESSONS } from '@/lib/lessons';
import { update, useAppState } from '@/lib/store';

export function Learn() {
  const read = useAppState()?.readLessons ?? [];
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const go = () => { const id = location.hash.slice(1); if (LESSONS.some((l) => l.id === id)) { setOpen(id); requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()); } };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  return (
    <>
      <h1>Богино хичээл</h1>
      <p className="lead">Нэг хичээл 2–3 минут. Төгсгөлд нь шууд хийх нэг алхам бий.</p>
      {LESSONS.map((l) => {
        const done = read.includes(l.id), on = open === l.id;
        return (
          <article key={l.id} id={l.id} className="lesson">
            <h2><button aria-expanded={on} onClick={() => setOpen(on ? null : l.id)}><span>{l.title}</span><small>{done ? 'Уншсан' : `${l.minutes} минут`}</small></button></h2>
            {on && <div><p>{l.intro}</p><ul>{l.points.map((p) => <li key={p}>{p}</li>)}</ul><p><b>Одоо:</b> {l.action}</p>
              <div className="row"><Link className="button primary" href={l.href}>{l.cta}</Link>{!done && <button onClick={() => update((s) => ({ ...s, readLessons: [...s.readLessons, l.id] }))}>Уншсан</button>}</div></div>}
          </article>
        );
      })}
      <p className="hint">Нэмж унших: <a href="https://www.sankhuugiinbolovsrol.mn" target="_blank" rel="noreferrer">Санхүүгийн боловсролын сайт</a></p>
    </>
  );
}
