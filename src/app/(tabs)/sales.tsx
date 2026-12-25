import { FlatList, StyleSheet } from 'react-native';

import { listFooter } from '@/components/brand';
import { ConfirmAction, RecordCard } from '@/components/RecordCard';
import { ErrorText, ListState } from '@/components/ui';
import { backend } from '@/lib/backend';
import { useProfile } from '@/lib/session';
import { useLoad } from '@/lib/useLoad';

export default function Sales() {
  const isAdmin = useProfile().role === 'admin';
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
              hint="Энэ борлуулалтын арматур салбарын үлдэгдэлд буцаж нэмэгдэнэ."
              onConfirm={async () => { await backend.voidSale(item.id); await reload(); }} />
          )}
        </RecordCard>
      )}
    />
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
