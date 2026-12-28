import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { backend } from '@/lib/backend';
import { formatDate, formatMeters, formatMoney, formatPieces } from '@/lib/format';
import { bucketLabel, isMonthly, periodTitle, splitBy, totalsOf } from '@/lib/report';
import { SALES_LIMIT, type Period, type Report } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { ErrorText, colors } from './ui';

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.meta, { flex: 1 }, strong && s.strong]}>{label}</Text>
      <Text style={[s.meta, strong && s.strong]}>{value}</Text>
    </View>
  );
}

/** Диаметр бүрийн зарсан хэмжээ. */
export function SoldItems({ report }: { report: Report }) {
  return totalsOf(report).items.map((i) => (
    <Row key={i.productId} label={`Ø${i.diameter} мм`} value={`${formatPieces(i.quantity, i.length)} (${formatMeters(i.quantity)})`} />
  ));
}

/** Нийт дүн, зарсан хэмжээ. `byBranch`: менежерт салбарын задаргаа. */
export function ReportTotals({ report, period, title, byBranch }: { report: Report | null; period: Period; title: string; byBranch: boolean }) {
  const t = report && totalsOf(report);
  const branches = new Map<string, number>();
  for (const r of report?.rows ?? []) branches.set(r.branchName, (branches.get(r.branchName) ?? 0) + r.amount + r.vatAmount);
  return (
    <View style={[s.card, { borderColor: colors.primary }]}>
      <Text style={s.meta}>{title}, {periodTitle[period].toLowerCase()}</Text>
      <Text style={s.total} numberOfLines={1} adjustsFontSizeToFit>{t ? formatMoney(t.total) : '…'}</Text>
      {report && t && (
        <>
          <Row label="НӨАТ-гүй дүн" value={formatMoney(t.amount)} />
          <Row label="НӨАТ 10%" value={formatMoney(t.vatAmount)} />
          <Row label="Борлуулалтын тоо" value={String(t.count)} />
          {t.count > 0 && (
            <View style={s.section}>
              <Row strong label="Зарсан хэмжээ" value={formatMeters(t.meters)} />
              <SoldItems report={report} />
            </View>
          )}
          {byBranch && branches.size > 0 && (
            <View style={s.section}>
              <Text style={s.strong}>Салбараар</Text>
              {[...branches].sort((a, b) => b[1] - a[1]).map(([name, sum]) => <Row key={name} label={name} value={formatMoney(sum)} />)}
            </View>
          )}
        </>
      )}
    </View>
  );
}

type Scope = { /** ReportRow.seller */ seller?: string; branchId?: number; /** Хэн зарсныг харуулах */ names?: boolean };

/** Нэг өдрийн (эсвэл сарын) борлуулалт бүр: он сар өдөр цаг минут, арматур, дүн. */
function SaleTimes({ bucket, byMonth, seller, branchId, names }: Scope & { bucket: string; byMonth: boolean }) {
  const { data, error } = useLoad(useCallback(() => backend.listSalesIn({ bucket, byMonth, seller, branchId }), [bucket, byMonth, seller, branchId]));
  return (
    <View style={s.sales}>
      <Text style={s.strong}>Борлуулалт бүр</Text>
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Text style={s.meta}>Ачаалж байна…</Text>}
      {data?.map((sale) => (
        <View key={sale.id} style={s.sale}>
          <Row strong label={formatDate(sale.createdAt)} value={formatMoney(sale.amount + sale.vatAmount)} />
          {names && <Text style={s.meta}>{sale.userName}, {sale.branchName}</Text>}
          {sale.items.map((i) => (
            <Row key={i.productId} label={`Ø${i.diameter} мм`} value={`${formatPieces(i.quantity, i.length)} (${formatMeters(i.quantity)})`} />
          ))}
        </View>
      ))}
      {data?.length === SALES_LIMIT && <Text style={s.meta}>Сүүлийн {SALES_LIMIT} борлуулалтыг харуулав. Бусдыг нь өдрөөр сонгож үзнэ үү.</Text>}
    </View>
  );
}

/** Өдөр өдрөөр (жилийн тайланд сар сараар). Мөр дээр дарвал арматурын задаргаа, борлуулалт бүрийн цаг нээгдэнэ. */
export function ReportDays({ report, period, ...scope }: Scope & { report: Report; period: Period }) {
  const [open, setOpen] = useState<string | null>(null);
  const days = splitBy(report, 'bucket').sort((a, b) => b.key.localeCompare(a.key));
  if (!days.length) return <Text style={[s.meta, { textAlign: 'center', padding: 16 }]}>Энэ хугацаанд борлуулалт алга.</Text>;
  return (
    <View style={s.card}>
      <Text style={s.strong}>{isMonthly(period) ? 'Сар сараар' : 'Өдөр өдрөөр'}</Text>
      {days.map(({ key, report: day }) => {
        const t = totalsOf(day);
        return (
          <View key={key} style={s.day}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === key }} style={s.dayHead} onPress={() => setOpen(open === key ? null : key)}>
              <View style={{ flex: 1 }}>
                <Text style={s.strong}>{bucketLabel(key, period)}</Text>
                <Text style={s.meta}>{formatMeters(t.meters)}, {t.count} борлуулалт</Text>
              </View>
              <Text style={s.money}>{formatMoney(t.total)}</Text>
              <Ionicons name={open === key ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
            </Pressable>
            {open === key && <><SoldItems report={day} /><SaleTimes bucket={key} byMonth={isMonthly(period)} {...scope} /></>}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: 6, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  total: { fontSize: 32, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 12 },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  strong: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  money: { fontSize: 16, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  section: { gap: 4, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  sales: { gap: 8, marginVertical: 8, padding: 12, borderRadius: 14, backgroundColor: colors.field },
  sale: { gap: 2, paddingTop: 8, borderTopWidth: 1, borderColor: colors.line },
  day: { gap: 4, paddingVertical: 4, borderTopWidth: 1, borderColor: colors.line },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
});
