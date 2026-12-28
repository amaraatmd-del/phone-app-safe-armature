import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useProfile } from '@/lib/session';
import { colors } from './ui';

export function Unread({ count }: { count: number }) {
  return count > 0 ? <View style={s.badge}><Text style={s.count}>{count > 99 ? '99+' : count}</Text></View> : null;
}

/** Менежерт ярианы жагсаалт, борлуулагчид менежертэй ярих чат нээнэ. */
export function ChatButton({ unread }: { unread: number }) {
  const { id, role } = useProfile();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Чат, уншаагүй ${unread}` : 'Чат'} hitSlop={6}
      style={({ pressed }) => [s.button, pressed && { opacity: 0.6 }]} onPress={() => router.push(role === 'admin' ? '/chat' : `/chat/${id}`)}>
      <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.primary} />
      <View style={s.corner}><Unread count={unread} /></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  corner: { position: 'absolute', top: -6, right: -6 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  count: { fontSize: 12, fontWeight: '800', color: colors.onPrimary, fontVariant: ['tabular-nums'] },
});
