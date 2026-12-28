import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, useIsFocused } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, BrandHeader } from '@/components/brand';
import { ChatButton } from '@/components/ChatButton';
import { colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { useProfile } from '@/lib/session';
import { useLoad } from '@/lib/useLoad';

const icon = (name: ComponentProps<typeof Ionicons>['name']) =>
  function TabIcon({ color, size }: { color: ColorValue | number | null | undefined; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

/** Дэлгэц бүр өөрийн тунгалаг биш дэвсгэртэй: эс бөгөөс өмнөх цэс доогуур нь харагдана. */
function TabScreen({ title, unread, children }: { title?: string; unread: number; children: ReactNode }) {
  const focused = useIsFocused();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop still={!focused} />
      <BrandHeader title={title} action={<ChatButton unread={unread} />} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const isAdmin = useProfile().role === 'admin';
  const { data: chats } = useLoad(backend.listChats, 15_000);
  const unread = chats?.reduce((n, c) => n + c.unread, 0) ?? 0;
  return (
    <Tabs
      screenLayout={({ options, children }) => <TabScreen title={options.title} unread={unread}>{children}</TabScreen>}
      screenOptions={{
        headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 10 }, sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { height: 62 + insets.bottom, backgroundColor: colors.solid, borderColor: colors.line },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Салбарууд', tabBarLabel: 'Салбар', tabBarIcon: icon('business-outline') }} />
      <Tabs.Screen name="sales" options={{ title: 'Борлуулалт', tabBarIcon: icon('trending-down-outline') }} />
      <Tabs.Screen name="orders" options={{ title: 'Нэмэлт захиалга', tabBarLabel: 'Захиалга', tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Protected guard={isAdmin}>
        <Tabs.Screen name="staff" options={{ title: 'Ажилтнууд', tabBarLabel: 'Ажилтан', tabBarIcon: icon('people-outline') }} />
      </Tabs.Protected>
      <Tabs.Screen name="profile" options={{ title: 'Бүртгэл', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
