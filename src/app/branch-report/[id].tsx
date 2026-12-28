import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, BrandFooter, BrandHeader } from '@/components/brand';
import { ReportDays, ReportTotals, Row } from '@/components/Report';
import { ErrorText, ListState, Segments, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { formatMeters, formatMoney } from '@/lib/format';
import { forBranch, periods, splitBy, totalsOf } from '@/lib/report';
import { canUseBranch, useProfile } from '@/lib/session';
import type { Period } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

/** Нэг салбарын борлуулалтын тайлан. Борлуулагч зөвхөн өөрийн салбарынхыг, борлуулагчаар задлалгүй харна. */
export default function BranchReport() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const branchId = Number(params.id);
  const profile = useProfile();
  const allowed = canUseBranch(profile, branchId);
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<Period>('all');
  const { data, error, refreshing, refresh, reload } = useLoad(useCallback(async () => {
    const [report, branch] = await Promise.all([backend.branchReport(period), backend.getBranch(branchId)]);
    return { period, name: branch.name, report: forBranch(report, branchId) };
  }, [period, branchId]));
  // Хугацаа солиход шинэ дүн иртэл хуучныг нь харуулахгүй.
  const report = data?.period === period ? data.report : null;
  const sellers = report && profile.role === 'admin' ? splitBy(report, 'seller')
    .map((x) => ({ key: x.key, name: x.report.rows[0].sellerName, totals: totalsOf(x.report) }))
    .sort((a, b) => b.totals.total - a.totals.total) : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <BrandHeader title={`${data?.name ?? params.name ?? 'Салбар'}, тайлан`} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <ScrollView contentContainerStyle={[s.list, { paddingBottom: 16 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        {allowed && <Segments value={period} onChange={setPeriod} options={[{ value: 'all', label: 'Бүгд' }, ...periods]} />}
        {!allowed ? <Text style={s.title}>Зөвхөн өөрийн салбарын тайланг харна.</Text> : !data ? <ListState loading={!error} error={error} empty="" onRetry={() => void reload()} /> : (
          <>
            <ErrorText>{error}</ErrorText>
            <ReportTotals report={report} period={period} title="Салбарын нийт борлуулалт" byBranch={false} />
            {sellers.length > 0 && (
              <View style={s.card}>
                <Text style={s.title}>Борлуулагчаар</Text>
                {sellers.map((x) => <Row key={x.key} label={`${x.name}, ${formatMeters(x.totals.meters)}`} value={formatMoney(x.totals.total)} />)}
              </View>
            )}
            {report && <ReportDays key={period} report={report} period={period} branchId={branchId} names={profile.role === 'admin'} />}
          </>
        )}
        <View style={{ marginTop: 'auto' }}><BrandFooter /></View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { gap: 6, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink },
});
