import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Backdrop, BrandFooter, BrandHeader } from '@/components/brand';
import { ReportDays, SoldItems } from '@/components/Report';
import { ErrorText, ListState, Segments, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { formatMeters, formatMoney } from '@/lib/format';
import { periodTitle, periods, splitBy, totalsOf } from '@/lib/report';
import type { Period, Report } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

/** Зөвхөн менежерт: борлуулагчдыг зарсан дүнгээр эрэмбэлнэ. */
export default function Ranking() {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<Period>('month');
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, refreshing, refresh, reload } = useLoad(useCallback(async () => {
    const [report, staff, branches] = await Promise.all([backend.salesReport(period), backend.listStaff(), backend.listBranches()]);
    const sold = splitBy(report, 'seller').map(({ key, report: own }) => ({
      key, name: own.rows[0].sellerName, branch: [...new Set(own.rows.map((r) => r.branchName))].join(', '), report: own,
    }));
    // Огт зараагүй борлуулагч ч жагсаалтад 0 дүнтэй харагдана.
    const idle = staff.filter((p) => p.role === 'seller' && !sold.some((x) => x.key === p.id)).map((p) => ({
      key: p.id, name: p.fullName || 'Нэргүй', branch: branches.find((b) => b.id === p.branchId)?.name ?? '', report: { rows: [], items: [] } as Report,
    }));
    const people = [...sold, ...idle].map((p) => ({ ...p, totals: totalsOf(p.report) })).sort((a, b) => b.totals.total - a.totals.total);
    return { period, people, total: totalsOf(report).total };
  }, [period]));
  const shown = data?.period === period ? data : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <BrandHeader title="Хэн илүү зарж байна?" onBack={() => (router.canGoBack() ? router.back() : router.replace('/sales'))} />
      <ScrollView contentContainerStyle={[s.list, { paddingBottom: 16 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        <Segments value={period} onChange={(p) => { setPeriod(p); setOpen(null); }} options={periods} />
        <Text style={s.meta}>{periodTitle[period]}, зарсан дүнгээр. Нэр дээр дарж өдөр өдрөөр нь харна.</Text>
        {data && <ErrorText>{error}</ErrorText>}
        {!shown || !shown.people.length
          ? <ListState loading={!shown} error={data ? '' : error} empty="Борлуулагч бүртгээгүй байна." onRetry={() => void reload()} />
          : shown.people.map((p, i) => (
            <View key={p.key} style={[s.card, i === 0 && p.totals.total > 0 && { borderColor: colors.primary }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === p.key }} style={s.head} onPress={() => setOpen(open === p.key ? null : p.key)}>
                <Text style={[s.rank, i === 0 && p.totals.total > 0 && { color: colors.primary }]}>{i + 1}</Text>
                {!p.key.startsWith('x:') && <Avatar userId={p.key} size={44} />}
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{p.name}</Text>
                  <Text style={s.meta}>{p.branch}</Text>
                </View>
                <Ionicons name={open === p.key ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </Pressable>
              <View style={s.head}>
                <Text style={[s.money, { flex: 1 }]}>{formatMoney(p.totals.total)}</Text>
                {shown.total > 0 && <Text style={s.meta}>нийт дүнгийн {Math.round((p.totals.total / shown.total) * 100)}%</Text>}
              </View>
              <Text style={s.meta}>{formatMeters(p.totals.meters)}, {p.totals.count} борлуулалт</Text>
              {open === p.key && p.totals.count > 0 && (
                <View style={{ gap: 12 }}>
                  <View style={{ gap: 4 }}><SoldItems report={p.report} /></View>
                  <ReportDays report={p.report} period={period} seller={p.key} />
                </View>
              )}
            </View>
          ))}
        <View style={{ marginTop: 'auto' }}><BrandFooter /></View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { gap: 8, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rank: { minWidth: 24, fontSize: 24, fontWeight: '800', color: colors.muted, textAlign: 'center' },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  money: { fontSize: 22, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
});
