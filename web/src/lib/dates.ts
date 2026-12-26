import type { Debt, Payment } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysBetween = (a: Date, b: Date) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);

/** 31-нд төлдөг өр 30 хоногтой сард сарын сүүлийн өдөр таарна. */
export function dueIn(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}
export const monthFromNow = (months: number, today: Date) => new Date(today.getFullYear(), today.getMonth() + months, 1);

export interface Due { debt: Debt; date: Date; days: number }

/** Дараагийн төлөх өдөр. Энэ сард төлбөр бүртгэсэн бол дараа сар; төлөөгүй бол өнгөрсөн өдөр хэвээр (days < 0). */
export function nextDue(debt: Debt, payments: Payment[], today: Date): Due {
  const y = today.getFullYear(), m = today.getMonth();
  let date = dueIn(y, m, debt.dueDay);
  const paid = payments.some((p) => p.debtId === debt.id && p.date.slice(0, 7) === iso(today).slice(0, 7));
  if (paid || iso(date) < debt.createdAt) date = dueIn(y, m + 1, debt.dueDay);
  return { debt, date, days: daysBetween(today, date) };
}
export const upcoming = (debts: Debt[], payments: Payment[], today: Date): Due[] =>
  debts.filter((d) => d.balance > 0 && d.minPayment > 0).map((d) => nextDue(d, payments, today)).sort((a, b) => a.days - b.days);

/** Энэ сард аль хэдийн төлсөн бол дахин хүү нэмэхгүйгээр шинэ үлдэгдлийг тооцоолно. */
export function estimateBalance(debt: Debt, payments: Payment[], amount: number, date: string): number {
  const already = payments.some((p) => p.debtId === debt.id && p.date.slice(0, 7) === date.slice(0, 7));
  const interest = already ? 0 : Math.round((debt.balance * debt.monthlyRate) / 100);
  return Math.max(0, debt.balance + interest - amount);
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 73) { out += '\r\n '; size = 1; }
    out += ch; size += n;
  }
  return out;
}

/** Утасны календарьт сар бүрийн сануулга болгож нэмэх файл. */
export function toIcs(dues: Due[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orgui//MN', 'CALSCALE:GREGORIAN'];
  for (const { debt, date } of dues) {
    const day = debt.dueDay;
    const rule = day <= 28 ? `BYMONTHDAY=${day}` : `BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
    lines.push(
      'BEGIN:VEVENT', `UID:${debt.id}@orgui`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${iso(date).replace(/-/g, '')}`,
      `RRULE:FREQ=MONTHLY;${rule}`, `SUMMARY:${esc(`Төлбөр: ${debt.name}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15H', `DESCRIPTION:${esc(`Маргааш ${debt.name} төлнө`)}`, 'END:VALARM', 'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
