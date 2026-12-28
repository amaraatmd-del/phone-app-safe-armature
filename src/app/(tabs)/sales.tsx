import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BrandFooter, listFooter } from '@/components/brand';
import { ConfirmAction, RecordCard } from '@/components/RecordCard';
import { ReportDays, ReportTotals } from '@/components/Report';
import { Button, ErrorText, ListState, Segments } from '@/components/ui';
import { backend } from '@/lib/backend';
import { periods } from '@/lib/report';
import { useProfile } from '@/lib/session';
import type { Period } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export default function Sales() {
  const profile = useProfile();
  const isAdmin = profile.role === 'admin';
  const [view, setView] = useState<'list' | 'report'>(isAdmin ? 'report' : 'list');
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Segments value={view} onChange={setView} options={[{ value: 'report', label: 'Тайлан' }, { value: 'list', label: 'Бүртгэл' }]} />
      </View>
      {view === 'report' ? <SalesReport isAdmin={isAdmin} userId={profile.id} /> : <SalesList isAdmin={isAdmin} />}
    </View>
  );
}

function SalesReport({ isAdmin, userId }: { isAdmin: boolean; userId: string }) {
  const [period, setPeriod] = useState<Period>('day');
  const { data, error, refreshing, refresh, reload } = useLoad(
    useCallback(async () => ({ period, report: await backend.salesReport(period) }), [period]),
  );
  // Хугацаа солиход шинэ дүн иртэл хуучныг нь харуулахгүй.
  const report = data?.period === period ? data.report : null;
  return (
    <ScrollView contentContainerStyle={s.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
      <Segments value={period} onChange={setPeriod} options={periods} />
      {!data ? <ListState loading={!error} error={error} empty="" onRetry={() => void reload()} /> : (
        <>
          <ErrorText>{error}</ErrorText>
          <ReportTotals report={report} period={period} title={isAdmin ? 'Нийт борлуулалт' : 'Миний борлуулалт'} byBranch={isAdmin} />
          {isAdmin && <Button title="Хэн илүү зарж байна?" onPress={() => router.push('/ranking')} />}
          {report && <ReportDays key={period} report={report} period={period} seller={isAdmin ? undefined : userId} names={isAdmin} />}
        </>
      )}
      <View style={{ marginTop: 'auto' }}><BrandFooter /></View>
    </ScrollView>
  );
}

function SalesList({ isAdmin }: { isAdmin: boolean }) {
  const { data, error, refreshing, refresh, reload } = useLoad(backend.listSales);
  return (
    <FlatList
      data={data} keyExtractor={(r) => String(r.id)} contentContainerStyle={s.list}
      refreshing={refreshing} onRefresh={() => void refresh()} {...listFooter}
      ListHeaderComponent={data && error ? <ErrorText>{error}</ErrorText> : undefined}
      ListEmptyComponent={
        <ListState loading={!data} error={error} onRetry={() => void reload()}
          empty="Борлуулалт алга. Салбараа нээгээд зарсан арматураа бүртгэнэ үү." />
      }
      renderItem={({ item }) => (
        <RecordCard record={item}>
          {isAdmin && item.status === 'done' && (
            <ConfirmAction danger title="Буруу бүртгэлийг буцаах" confirm="Тийм, буцаах"
              hint="Энэ борлуулалтын арматур салбарын үлдэгдэлд буцаж нэмэгдэнэ. Дүн нь тайлангаас хасагдана."
              onConfirm={async () => { await backend.voidSale(item.id); await reload(); }} />
          )}
        </RecordCard>
      )}
    />
  );
}

const s = StyleSheet.create({
  top: { padding: 16, paddingBottom: 0, width: '100%', maxWidth: 640, alignSelf: 'center' },
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
