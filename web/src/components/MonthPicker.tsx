'use client';
import { monthOf, shiftMonth } from '@/lib/money';
export const monthName = (m: string) => `${m.slice(0, 4)} оны ${Number(m.slice(5))}-р сар`;
export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return <div className="month"><button onClick={() => onChange(shiftMonth(month, -1))} aria-label="Өмнөх сар">‹</button><h2 aria-live="polite">{monthName(month)}</h2><button disabled={month >= monthOf(new Date())} onClick={() => onChange(shiftMonth(month, 1))} aria-label="Дараагийн сар">›</button></div>;
}
