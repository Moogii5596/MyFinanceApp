export const group = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const money = (n: number) => `${n < 0 ? '−' : ''}${group(n)}₮`;
export function shortMoney(n: number): string {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)} тэрбум`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)} сая`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} мянга`;
  return String(Math.round(n));
}
export const percent = (n: number, digits = 0) => `${+n.toFixed(digits)}%`;
export const monthYear = (d: Date) => `${d.getFullYear()} оны ${d.getMonth() + 1}-р сар`;
export const monthDay = (d: Date) => `${d.getMonth() + 1}-р сарын ${d.getDate()}`;
export function duration(months: number): string {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} жил`, (m || !y) && `${m} сар`].filter(Boolean).join(' ');
}
/** Залгавартай: "1 жил 3 сараар", "2 жилээр" */
export const durationBy = (months: number) => duration(months) + (months % 12 || !months ? 'аар' : 'ээр');
export const parseMoney = (s: string) => Math.min(Number(s.replace(/\D/g, '').slice(0, 13)) || 0, 1e12);
export const parseDecimal = (s: string) => { const n = Number(s.replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
