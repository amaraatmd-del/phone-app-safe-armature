import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Backdrop, BrandHeader, listFooter } from '@/components/brand';
import { Unread } from '@/components/ChatButton';
import { ErrorText, ListState, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { formatDate } from '@/lib/format';
import type { Chat } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

const preview = (c: Chat) => c.lastBody || (c.lastType === 'image' ? 'Зураг' : c.lastType === 'video' ? 'Бичлэг' : 'Мессеж алга');

/** Зөвхөн менежерт: борлуулагчидтай хийсэн яриа. */
export default function Chats() {
  const { data, error, refreshing, refresh, reload } = useLoad(backend.listChats, 8_000);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <BrandHeader title="Чат" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <FlatList
        data={data} keyExtractor={(c) => c.sellerId} contentContainerStyle={s.list}
        refreshing={refreshing} onRefresh={() => void refresh()} {...listFooter}
        ListHeaderComponent={data && error ? <ErrorText>{error}</ErrorText> : undefined}
        ListEmptyComponent={<ListState loading={!data} error={error} empty="Борлуулагч бүртгээгүй байна." onRetry={() => void reload()} />}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" style={({ pressed }) => [s.row, item.unread > 0 && { borderColor: colors.primary }, pressed && { opacity: 0.7 }]}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.sellerId, name: item.sellerName } })}>
            <Avatar userId={item.sellerId} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name} numberOfLines={1}>{item.sellerName}</Text>
              {!!item.branchName && <Text style={s.meta} numberOfLines={1}>{item.branchName}</Text>}
              <Text style={[s.last, item.unread > 0 && s.fresh]} numberOfLines={1}>{preview(item)}</Text>
              {item.lastAt && <Text style={s.meta}>{formatDate(item.lastAt)}</Text>}
            </View>
            <Unread count={item.unread} />
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 10, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  last: { fontSize: 15, color: colors.muted },
  fresh: { color: colors.ink, fontWeight: '600' },
  meta: { fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
});
