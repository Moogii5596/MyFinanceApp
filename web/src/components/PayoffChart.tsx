'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { monthFromNow } from '@/lib/dates';
import type { Simulation } from '@/lib/engine';
import { money, monthYear, shortMoney } from '@/lib/format';

const H = 210, TOP = 14, BOTTOM = 26, LEFT = 58, RIGHT = 14;

/** Өрийн шат: сар бүрийн үлдэгдэл тэг хүртэл бууна. */
export function PayoffChart({ plan, baseline, today }: { plan: Simulation; baseline: Simulation; today: Date }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const tip = useId();
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compare = baseline.feasible && baseline.months > plan.months;
  const months = compare ? baseline.months : plan.months;
  const max = Math.max(...plan.timeline, ...(compare ? baseline.timeline : []));
  const unit = 10 ** Math.floor(Math.log10(max));
  const step = [0.5, 1, 2, 2.5, 5].map((k) => k * unit).find((s) => max / s <= 4) ?? unit * 5;
  const top = Math.ceil(max / step) * step;
  const x = (m: number) => LEFT + (m / months) * (w - LEFT - RIGHT);
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
  const stairs = (t: number[]) => t.map((v, m) => (m === 0 ? `M${x(0)},${y(v)}` : `H${x(m)}V${y(v)}`)).join('');
  const every = [1, 2, 3, 6, 12, 24, 60, 120].find((n) => (months / n) * 74 <= w - LEFT - RIGHT) ?? 240;
  const ticks = Array.from({ length: Math.floor(months / every) + 1 }, (_, i) => i * every);
  const label = (m: number) => { const d = monthFromNow(m, today); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setAt(Math.min(months, Math.max(0, Math.round(((clientX - r.left - LEFT) / (w - LEFT - RIGHT)) * months))));
  };
  const closing = at === null ? [] : plan.payoffs.filter((p) => p.month === at);

  return (
    <figure className="chart">
      <figcaption>
        <span>Нийт үлдэгдэл, ₮</span>
        {compare && <span className="legend"><span><i className="k-plan" />Таны төлөвлөгөө</span><span><i className="k-base" />Зөвхөн заавал төлөх дүн</span></span>}
      </figcaption>
      <div ref={box} className="plot" tabIndex={0} role="group" aria-label={`Өрийн үлдэгдэл ${plan.months} сард тэг болно. Сумтай товчоор сар сонгоно.`} aria-describedby={at === null ? undefined : tip}
        onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (d) { e.preventDefault(); setAt((v) => Math.min(months, Math.max(0, (v ?? (d > 0 ? -1 : 1)) + d))); }
          if (e.key === 'Escape') setAt(null);
        }}>
        {w > 0 && (
          <svg width={w} height={H} aria-hidden>
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
              <g key={v}><line className="grid" x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{shortMoney(v)}</text></g>
            ))}
            {ticks.map((m) => <text key={m} x={x(m)} y={H - 6} textAnchor={m === 0 ? 'start' : x(m) > w - 40 ? 'end' : 'middle'}>{label(m)}</text>)}
            <path className="area" d={`${stairs(plan.timeline)}L${x(0)},${y(0)}Z`} />
            {compare && <path className="base" d={stairs(baseline.timeline)} />}
            <path className="plan" d={stairs(plan.timeline)} />
            {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={TOP} y2={y(0)} />}
            {plan.payoffs.map((p) => <circle key={p.debtId} cx={x(p.month)} cy={y(plan.timeline[p.month])} r={5} />)}
          </svg>
        )}
        {at !== null && (
          <div className="tip" id={tip} role="status" style={x(at) > w / 2 ? { right: w - x(at) + 10 } : { left: x(at) + 10 }}>
            <small>{monthYear(monthFromNow(at, today))}</small>
            <span><i className="k-plan" /><b>{money(plan.timeline[at] ?? 0)}</b> төлөвлөгөө</span>
            {compare && <span><i className="k-base" /><b>{money(baseline.timeline[at] ?? 0)}</b> заавал төлөх</span>}
            {closing.map((c) => <span key={c.debtId}>{c.name} дууслаа</span>)}
          </div>
        )}
      </div>
      <details><summary>Хүснэгтээр харах</summary>
        <div className="scroll"><table>
          <thead><tr><th>Сар</th><th>Төлөвлөгөө</th>{compare && <th>Зөвхөн заавал төлөх</th>}</tr></thead>
          <tbody>{Array.from({ length: months + 1 }, (_, m) => <tr key={m}><td>{label(m)}</td><td>{money(plan.timeline[m] ?? 0)}</td>{compare && <td>{money(baseline.timeline[m] ?? 0)}</td>}</tr>)}</tbody>
        </table></div>
      </details>
    </figure>
  );
}
