import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { BranchLines, BranchPhoto } from '@/components/BranchInfo';
import { listFooter } from '@/components/brand';
import { ErrorText, ListState, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { formatMeters, formatNumber, totalMeters, totalPieces } from '@/lib/format';
import { useProfile } from '@/lib/session';
import type { Branch, Item } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export default function Branches() {
  const { branchId } = useProfile();
  const { data, error, refreshing, refresh, reload } = useLoad(backend.listBranches);
  const columns = useWindowDimensions().width >= 820 ? 2 : 1;
  const own = (id: number) => id === branchId;
  return (
    <FlatList
      key={columns} numColumns={columns} columnWrapperStyle={columns > 1 ? { gap: 14 } : undefined}
      data={data && [...data].sort((a, b) => Number(own(b.id)) - Number(own(a.id)))}
      keyExtractor={(b) => String(b.id)} contentContainerStyle={s.list}
      refreshing={refreshing} onRefresh={() => void refresh()} {...listFooter}
      ListHeaderComponent={data && error ? <ErrorText>{error}</ErrorText> : undefined}
      ListEmptyComponent={<ListState loading={!data} error={error} empty="Салбар бүртгээгүй байна." onRetry={() => void reload()} />}
      renderItem={({ item }) => <BranchCard branch={item} own={own(item.id)} />}
    />
  );
}

function BranchCard({ branch, own }: { branch: Branch; own: boolean }) {
  return (
    <Pressable accessibilityRole="button" style={({ pressed }) => [s.card, own && s.own, pressed && { opacity: 0.7 }]}
      onPress={() => router.push({ pathname: '/branch/[id]', params: { id: branch.id, name: branch.name } })}>
      <BranchPhoto branch={branch} />
      <View style={s.head}>
        <Text style={s.name}>{branch.name}</Text>
        {own && <Text style={s.ownTag}>Таны салбар</Text>}
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </View>
      <BranchLines branch={branch} />
      <View style={s.stock}>
        <View style={s.stockHead}>
          <Text style={s.meta}>Тоо хэмжээ, боодол</Text>
          <Text style={s.total}>{formatNumber(totalPieces(branch.stock))} <Text style={s.meta}>({formatMeters(totalMeters(branch.stock))})</Text></Text>
        </View>
        <View style={s.sizes}>{branch.stock.map((i) => <Size key={i.productId} item={i} />)}</View>
      </View>
    </Pressable>
  );
}

function Size({ item }: { item: Item }) {
  const pieces = totalPieces([item]);
  return (
    <View style={s.size}>
      <Text style={s.meta}>Ø{item.diameter}</Text>
      {/* Бүтэн боодолгүй үлдэгдлийг 0 гэж төөрөгдүүлэхгүй. */}
      <Text style={[s.sizeValue, item.quantity === 0 && { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit>
        {pieces || !item.quantity ? formatNumber(pieces) : formatMeters(item.quantity)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 14, flexGrow: 1, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  card: { flex: 1, gap: 14, padding: 18, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  own: { borderColor: colors.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.ink },
  ownTag: { fontSize: 13, fontWeight: '600', color: colors.onPrimary, backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  stock: { gap: 10, marginTop: 'auto', paddingTop: 14, borderTopWidth: 1, borderColor: colors.line },
  stockHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 },
  meta: { fontSize: 13, fontWeight: '400', color: colors.muted, fontVariant: ['tabular-nums'] },
  total: { fontSize: 18, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  sizes: { flexDirection: 'row', gap: 6 },
  size: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 12, backgroundColor: colors.field },
  sizeValue: { fontSize: 17, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
});
