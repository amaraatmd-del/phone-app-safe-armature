import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, BrandFooter, BrandHeader } from './brand';
import { colors } from './ui';

/** Нэвтрэх, бүртгүүлэх дэлгэцийн нийтлэг бүтэц. */
export function AuthLayout({ pill, title, subtitle, children }: { pill: string; title: string; subtitle: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 900;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <BrandHeader />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: 16 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          <View style={[s.main, wide && s.mainWide]}>
            <View style={[s.intro, wide && { flex: 1 }]}>
              <Text style={s.pill}>{pill}</Text>
              <Text accessibilityRole="header" style={[s.title, wide && s.titleWide]}>{title}</Text>
              <Text style={s.subtitle}>{subtitle}</Text>
            </View>
            <View style={[s.side, wide && { flex: 1 }]}>{children}</View>
          </View>
          <BrandFooter />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export const authStyles = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 20, gap: 14 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});

const s = StyleSheet.create({
  content: { flexGrow: 1, padding: 16, gap: 24, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  main: { flexGrow: 1, justifyContent: 'center', gap: 24, width: '100%', maxWidth: 460, alignSelf: 'center' },
  mainWide: { flexDirection: 'row', alignItems: 'center', gap: 56, maxWidth: 1040 },
  intro: { gap: 12, alignItems: 'flex-start' },
  side: { gap: 20 },
  pill: { color: colors.ink, fontSize: 14, fontWeight: '500', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, overflow: 'hidden' },
  title: { color: colors.ink, fontSize: 32, lineHeight: 38, fontWeight: '800' },
  titleWide: { fontSize: 48, lineHeight: 55 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24 },
});
