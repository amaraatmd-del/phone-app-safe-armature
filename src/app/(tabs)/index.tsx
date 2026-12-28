import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { BranchLines, BranchPhoto } from '@/components/BranchInfo';
import { listFooter } from '@/components/brand';
import { ErrorText, ListState, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { formatMeters, formatMoney, formatNumber, totalMeters, totalPieces } from '@/lib/format';
import { forBranch, totalsOf } from '@/lib/report';
import { useProfile } from '@/lib/session';
import type { Branch, Item, Report } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export default function Branches() {
  const { branchId, role } = useProfile();
  const isAdmin = role === 'admin';
  const { data: loaded, error, refreshing, refresh, reload } = useLoad(useCallback(async () => {
    // Салбарын борлуулалтын дүнг зөвхөн менежер харна.
    const [branches, report] = await Promise.all([backend.listBranches(), isAdmin ? backend.salesReport('all') : null]);
    return { branches, report };
  }, [isAdmin]));
  const data = loaded?.branches;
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
      renderItem={({ item }) => <BranchCard branch={item} own={own(item.id)} report={loaded?.report ? forBranch(loaded.report, item.id) : null} />}
    />
  );
}

function BranchCard({ branch, own, report }: { branch: Branch; own: boolean; report: Report | null }) {
  return (
    <View style={[s.card, own && s.own]}>
      <Pressable accessibilityRole="button" style={({ pressed }) => [s.cardMain, pressed && { opacity: 0.7 }]}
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
      {report && <BranchSales branch={branch} report={report} />}
    </View>
  );
}

/** Менежерт: салбарын нийт борлуулалт. Дарахад дэлгэрэнгүй тайлан нээгдэнэ. */
function BranchSales({ branch, report }: { branch: Branch; report: Report }) {
  const t = totalsOf(report);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${branch.name} тайлан`} style={({ pressed }) => [s.sales, pressed && { opacity: 0.6 }]}
      onPress={() => router.push({ pathname: '/branch-report/[id]', params: { id: branch.id, name: branch.name } })}>
      <Ionicons name="bar-chart-outline" size={22} color={colors.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.meta}>Тайлан, нийт борлуулалт</Text>
        <Text style={s.money} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(t.total)}</Text>
        <Text style={s.meta}>{t.count ? `${formatMeters(t.meters)}, ${t.count} борлуулалт` : 'Борлуулалт хараахан алга'}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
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
  cardMain: { flexGrow: 1, gap: 14 },
  own: { borderColor: colors.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.ink },
  ownTag: { fontSize: 13, fontWeight: '600', color: colors.onPrimary, backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  stock: { gap: 10, marginTop: 'auto', paddingTop: 14, borderTopWidth: 1, borderColor: colors.line },
  stockHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 },
  meta: { fontSize: 13, fontWeight: '400', color: colors.muted, fontVariant: ['tabular-nums'] },
  total: { fontSize: 18, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  sales: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.field },
  money: { fontSize: 20, fontWeight: '800', color: colors.primary, fontVariant: ['tabular-nums'] },
  sizes: { flexDirection: 'row', gap: 6 },
  size: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 12, backgroundColor: colors.field },
  sizeValue: { fontSize: 17, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
});
