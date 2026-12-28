import { round2 } from './format';
import type { Period, Report, ReportItem } from './types';

export const periods: { value: Period; label: string }[] = [
  { value: 'day', label: 'Өдөр' }, { value: 'week', label: '7 хоног' }, { value: 'month', label: 'Сар' }, { value: 'year', label: 'Жил' },
];
export const periodTitle: Record<Period, string> = {
  day: 'Өнөөдөр', week: 'Сүүлийн 7 хоног', month: 'Энэ сар', year: 'Энэ жил', all: 'Бүх хугацаа',
};

/** Жил, бүх хугацааны тайлан сараар бүлэглэгдэнэ. */
export const isMonthly = (period: Period) => period === 'year' || period === 'all';

const weekdays = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
/** '2026-12-25' → "12.25, Баасан"; жилийн тайланд "12-р сар". */
export function bucketLabel(bucket: string, period: Period) {
  const [year, month, day] = bucket.split('-').map(Number);
  if (period === 'all') return `${year} оны ${month}-р сар`;
  if (period === 'year') return `${month}-р сар`;
  return `${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}, ${weekdays[new Date(year, month - 1, day).getDay()]}`;
}

/** Диаметр бүрээр нэгтгэнэ. */
export function sumItems(items: ReportItem[]) {
  const byProduct = new Map<number, ReportItem>();
  for (const i of items) {
    const known = byProduct.get(i.productId);
    byProduct.set(i.productId, { ...i, quantity: round2((known?.quantity ?? 0) + i.quantity) });
  }
  return [...byProduct.values()].sort((a, b) => a.diameter - b.diameter);
}

export function totalsOf({ rows, items }: Report) {
  const sum = (key: 'count' | 'amount' | 'vatAmount') => rows.reduce((n, r) => n + r[key], 0);
  return {
    count: sum('count'), amount: sum('amount'), vatAmount: sum('vatAmount'), total: sum('amount') + sum('vatAmount'),
    meters: round2(items.reduce((n, i) => n + i.quantity, 0)), items: sumItems(items),
  };
}

export const forBranch = ({ rows, items }: Report, branchId: number): Report => ({
  rows: rows.filter((r) => r.branchId === branchId), items: items.filter((i) => i.branchId === branchId),
});

/** Мөр, арматурыг нэг түлхүүрээр (өдөр эсвэл борлуулагч) хэсэглэнэ. */
export function splitBy(report: Report, key: 'bucket' | 'seller') {
  return [...new Set(report.rows.map((r) => r[key]))].map((value) => ({
    key: value, report: { rows: report.rows.filter((r) => r[key] === value), items: report.items.filter((i) => i[key] === value) },
  }));
}
