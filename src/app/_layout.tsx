import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { StyleSheet, Text, View } from 'react-native';

import { Backdrop, BrandHeader } from '@/components/brand';
import { Button, ListState, Loading, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { SessionProvider, useSession } from '@/lib/session';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.primary, background: colors.bg, card: colors.solid } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <SessionProvider>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: colors.bg }}><Navigator /></View>
      </SessionProvider>
    </ThemeProvider>
  );
}

function Navigator() {
  const { userId, profile, failed, retry } = useSession();
  if (userId && failed && !profile) {
    return (
      <>
        <ListState loading={false} error="Бүртгэлийн мэдээллийг ачаалж чадсангүй." empty="" onRetry={retry} />
        <Button kind="outline" title="Гарах" onPress={() => void backend.signOut()} style={{ margin: 24 }} />
      </>
    );
  }
  if (userId === undefined || (userId && !profile)) return <Loading />;
  if (profile?.role === 'new') return <Waiting email={profile.email} onRetry={retry} />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!profile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="branch/[id]" />
        <Stack.Screen name="branch-report/[id]" />
        <Stack.Screen name="chat/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'admin'}>
        <Stack.Screen name="ranking" />
        <Stack.Screen name="chat/index" />
        <Stack.Screen name="person/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
    </Stack>
  );
}

/** Нэвтэрсэн боловч менежер салбарт нь бүртгээгүй ажилтан. */
function Waiting({ email, onRetry }: { email: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <BrandHeader />
      <View style={s.waiting}>
        <Text style={s.title}>Менежерийн зөвшөөрөл хүлээж байна</Text>
        <Text style={s.text}>Менежер таныг салбарт тань бүртгэсний дараа апп нээгдэнэ. Менежертээ хэлээрэй.</Text>
        <Text style={s.text}>Дараа нэвтрэх имэйл: <Text style={{ color: colors.ink, fontWeight: '700' }}>{email}</Text></Text>
        <Button title="Дахин шалгах" onPress={onRetry} />
        <Button kind="outline" title="Гарах" onPress={() => void backend.signOut()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  waiting: { flex: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 460, alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  text: { fontSize: 16, lineHeight: 23, color: colors.muted },
});
