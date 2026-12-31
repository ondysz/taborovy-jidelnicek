import { UNITS } from '../constants';
import type { Unit } from '../types';

const nf = (digits: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: digits });

export const formatNumber = (n: number, digits = 2) => nf(digits).format(n);

export function formatAmount(amount: number, unit: Unit): string {
  if (unit === 'g' || unit === 'ml') {
    if (amount >= 1000) return `${nf(2).format(amount / 1000)} ${unit === 'g' ? 'kg' : 'l'}`;
    return `${nf(amount < 100 ? 1 : 0).format(amount)} ${unit}`;
  }
  const shown = Math.round(amount * 10) / 10;
  const [one, few, many] = UNITS[unit];
  const word = !Number.isInteger(shown) ? few : shown === 1 ? one : shown >= 2 && shown <= 4 ? few : many;
  return `${nf(1).format(amount)} ${word}`;
}

/** Nákup zaokrouhlujeme nahoru až po sečtení, na celé kusy, gramy a mililitry. */
export const roundForShopping = (amount: number) => Math.ceil(amount - 1e-6);

/** České skloňování: 1 den, 2 dny, 5 dní. */
export function plural(n: number, one: string, few: string, many: string): string {
  const word = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return `${formatNumber(n)} ${word}`;
}

export function dayDate(startDate: string | null, index: number): Date | null {
  if (!startDate) return null;
  const [y, m, d] = startDate.split('-').map(Number);
  const date = new Date(y, m - 1, d + index);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Datum bez časové zóny jako YYYY-MM-DD. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function formatDay(startDate: string | null, index: number): string {
  const date = dayDate(startDate, index);
  return date
    ? new Intl.DateTimeFormat('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(date)
    : '';
}

export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'cs');

/** Hledání bez ohledu na velikost písmen a diakritiku. */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

