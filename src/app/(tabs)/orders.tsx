import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { listFooter } from '@/components/brand';
import { ConfirmAction, RecordCard } from '@/components/RecordCard';
import { ErrorText, ListState, Segments } from '@/components/ui';
import { backend } from '@/lib/backend';
import { useProfile } from '@/lib/session';
import type { Order } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export default function Orders() {
  const [view, setView] = useState<'active' | 'closed'>('active');
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Segments value={view} onChange={setView}
          options={[{ value: 'active', label: 'Идэвхтэй' }, { value: 'closed', label: 'Дууссан' }]} />
      </View>
      <OrderList key={view} active={view === 'active'} />
    </View>
  );
}

function OrderList({ active }: { active: boolean }) {
  const { data, error, refreshing, refresh, reload } = useLoad(useCallback(() => backend.listOrders(active), [active]));
  return (
    <FlatList
      data={data} keyExtractor={(o) => String(o.id)} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled"
      refreshing={refreshing} onRefresh={() => void refresh()} {...listFooter}
      ListHeaderComponent={data && error ? <ErrorText>{error}</ErrorText> : undefined}
      ListEmptyComponent={
        <ListState loading={!data} error={error} onRetry={() => void reload()}
          empty={active ? 'Идэвхтэй захиалга алга.' : 'Дууссан захиалга алга.'} />
      }
      renderItem={({ item }) => <RecordCard record={item}><Actions order={item} onDone={reload} /></RecordCard>}
    />
  );
}

function Actions({ order, onDone }: { order: Order; onDone: () => Promise<void> }) {
  const profile = useProfile();
  const [open, setOpen] = useState<'approve' | 'reject' | null>(null);
  const after = (action: Promise<void>) => action.then(onDone);

  if (order.status === 'approved') {
    return (
      <ConfirmAction title="Ачаа хүлээн авсан" confirm="Тийм, авсан"
        hint="Тоогоо шалгасан уу? Энэ хэмжээ салбарын үлдэгдэлд нэмэгдэнэ."
        onConfirm={() => after(backend.receiveOrder(order.id))} />
    );
  }
  if (order.status !== 'pending') return null;
  if (profile.role === 'admin') {
    return (
      <View style={{ gap: 10 }}>
        {open !== 'reject' && (
          <ConfirmAction title="Баталгаажуулах" confirm="Тийм, батлах" noteLabel="Борлуулагчид хариу (заавал биш)"
            hint="Ачаа салбарт ирж, хүлээн авсны дараа үлдэгдэл нэмэгдэнэ." onOpen={(o) => setOpen(o ? 'approve' : null)}
            onConfirm={(note) => after(backend.decideOrder(order.id, true, note))} />
        )}
        {open !== 'approve' && (
          <ConfirmAction danger title="Татгалзах" confirm="Тийм, татгалзах" noteLabel="Шалтгаан (заавал биш)"
            hint="Татгалзсан захиалгыг сэргээх боломжгүй." onOpen={(o) => setOpen(o ? 'reject' : null)}
            onConfirm={(note) => after(backend.decideOrder(order.id, false, note))} />
        )}
      </View>
    );
  }
  if (order.userId !== profile.id) return null;
  return (
    <ConfirmAction danger title="Захиалга цуцлах" confirm="Тийм, цуцлах" hint="Цуцалсан захиалгыг сэргээх боломжгүй."
      onConfirm={() => after(backend.cancelOrder(order.id))} />
  );
}

const s = StyleSheet.create({
  top: { padding: 16, paddingBottom: 0, width: '100%', maxWidth: 640, alignSelf: 'center' },
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
