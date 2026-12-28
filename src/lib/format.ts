import { AppError, type Item, type OrderStatus, type Role, type SaleStatus } from './types';

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function formatNumber(n: number) {
  const [whole, fraction] = String(round2(n)).split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ',')}${fraction ? `.${fraction}` : ''}`;
}
export const formatMeters = (m: number) => `${formatNumber(m)} м`;

export const formatMoney = (n: number) => `${formatNumber(n)} ₮`;

/** record_sale SQL функцтэй ижил тооцоо. */
export function priceOf(items: Item[], vat: boolean) {
  const amount = Math.round(round2(items.reduce((n, i) => n + i.quantity * i.price, 0)));
  return { amount, vatAmount: vat ? Math.round(amount / 10) : 0 };
}

/** Метрийг бүтэн боодол + үлдсэн метр болгоно: 250 м (100 м боодолтой) → "2 боодол + 50 м". */
export function formatPieces(meters: number, length: number) {
  const pieces = Math.floor(round2(meters / length) + 1e-9);
  const rest = round2(meters - pieces * length);
  if (rest <= 0) return `${formatNumber(pieces)} боодол`;
  return pieces ? `${formatNumber(pieces)} боодол + ${formatMeters(rest)}` : formatMeters(rest);
}

/** Метр нь үндсэн, боодол нь хаалтад: "800 м (4 боодол)". Боодолд хүрэхгүй бол зөвхөн метр. */
export const formatQuantity = (meters: number, length: number) =>
  meters >= length ? `${formatMeters(meters)} (${formatPieces(meters, length)})` : formatMeters(meters);

/** Бүтэн боодол болгож дээш нь бүхэлтгэнэ: 6 мм-ийн 100 м → 200 м. Аль хэдийн бүтэн бол хэвээр. */
export const wholePieces = (meters: number, length: number) => round2(Math.ceil(round2(meters / length) - 1e-9) * length);

export const totalPieces = (items: Item[]) => items.reduce((n, i) => n + Math.floor(i.quantity / i.length + 1e-9), 0);
export const totalMeters = (items: Item[]) => round2(items.reduce((n, i) => n + i.quantity, 0));

export type Unit = 'piece' | 'meter';
export const unitLabel: Record<Unit, string> = { piece: 'боодол', meter: 'м' };

/** Оруулсан тоог метр болгоно. Боодол бүхэл тоо байна; метрт "5,5" ба "5.5" хоёул болно. Буруу бол null. */
export function parseQuantity(text: string, unit: Unit, length: number): number | null {
  const t = text.trim().replace(',', '.');
  if (unit === 'piece') return /^\d{1,5}$/.test(t) ? round2(Number(t) * length) : null;
  return /^\d{1,6}(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}

export const cleanName = (text: string) => text.trim().replace(/\s+/g, ' ');
/** Жижиг үсэгтэй, зайгүй имэйл. Буруу бол null. */
export function parseEmail(text: string): string | null {
  const email = text.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
/** Монгол 8 оронтой дугаар. Буруу бол null. */
export function parsePhone(text: string): string | null {
  const digits = text.replace(/\D/g, '').replace(/^976(?=\d{8}$)/, '');
  return /^\d{8}$/.test(digits) ? digits : null;
}
export const localPhone = (phone: string) => phone.replace(/^\+?976(?=\d{8}$)/, '');

export function formatDate(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const statusLabel: Record<OrderStatus | SaleStatus, string> = {
  pending: 'Хүлээгдэж буй',
  approved: 'Батлагдсан',
  received: 'Хүлээн авсан',
  rejected: 'Татгалзсан',
  cancelled: 'Цуцалсан',
  done: 'Зарсан',
  voided: 'Буцаасан',
};
export const roleLabel: Record<Role, string> = { new: 'Эрхгүй', seller: 'Борлуулагч', admin: 'Менежер' };

export const newRequestKey = () =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

export const errorText = (e: unknown) =>
  e instanceof AppError ? e.message : 'Алдаа гарлаа. Интернэтээ шалгаад дахин оролдоно уу.';
