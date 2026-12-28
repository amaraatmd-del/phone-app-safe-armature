import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from './ui';

export const COMPANY = 'Safe Armature LLC';
const mark = require('../../assets/logo-mark.png');

/** Байрлал (%), хэмжээ, эргэлт. Тогтмол тул дахин зурахад үсрэхгүй. */
const shards = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37 + 5) % 100, top: (i * 61 + 9) % 100, width: 5 + ((i * 7) % 13), height: 12 + ((i * 11) % 30),
  rotate: `${(i * 53) % 180}deg`, opacity: 0.16 + ((i * 3) % 7) * 0.06, depth: 8 + (i % 4) * 9,
}));

/** Хар дэвсгэр дээр аажим хөвөх нил ягаан хэлтэрхийнүүд. Эцгийнхээ бүх талбайг дүүргэнэ. */
export function Backdrop({ still = false }: { still?: boolean }) {
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const step = (toValue: number) =>
      Animated.timing(drift, { toValue, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => { if (active && !reduced) loop.start(); });
    return () => { active = false; loop.stop(); };
  }, [drift, still]);
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, s.backdrop]}>
      {shards.map(({ left, top, depth, rotate, ...size }, i) => (
        <Animated.View key={i} style={[s.shard, size, {
          left: `${left}%`, top: `${top}%`,
          transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [depth, -depth] }) }, { rotate }, { skewY: '24deg' }],
        }]} />
      ))}
    </View>
  );
}

export function BrandHeader({ title, onBack, action }: { title?: string; onBack?: () => void; /** Лого мөрийн баруун талд */ action?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: top }]}>
      <View style={[s.brandRow, !!action && { gap: 8 }]}>
        <Image source={mark} style={s.mark} resizeMode="contain" accessibilityIgnoresInvertColors alt="" />
        <Text style={[s.brand, !!action && { fontSize: 17 }]} numberOfLines={1}>{COMPANY}</Text>
        {action && <View style={{ marginLeft: 'auto' }}>{action}</View>}
      </View>
      {title !== undefined && (
        <View style={s.titleRow}>
          {onBack && (
            <Pressable accessibilityRole="button" accessibilityLabel="Буцах" hitSlop={6} onPress={onBack} style={s.back}>
              <Ionicons name="arrow-back" size={20} color={colors.ink} />
            </Pressable>
          )}
          <Text accessibilityRole="header" style={s.title} numberOfLines={2}>{title}</Text>
        </View>
      )}
    </View>
  );
}

export function BrandFooter() {
  return (
    <View style={s.footer}>
      <View style={s.footerBrand}>
        <Image source={mark} style={s.footerMark} resizeMode="contain" accessibilityIgnoresInvertColors alt="" />
        <Text style={s.footerName}>© {new Date().getFullYear()} {COMPANY}</Text>
      </View>
      <Text style={s.tagline}>Арматурын үлдэгдэл, борлуулалт, захиалга</Text>
    </View>
  );
}

/** Жагсаалт богино үед footer доод ирмэгт байрлана. */
export const listFooter = { ListFooterComponent: BrandFooter, ListFooterComponentStyle: { marginTop: 'auto', paddingTop: 14 } } as const;

const s = StyleSheet.create({
  backdrop: {
    overflow: 'hidden', pointerEvents: 'none', backgroundColor: colors.bg,
    backgroundImage: 'linear-gradient(155deg, rgba(137,106,189,0.30) 0%, rgba(8,5,13,0) 42%, rgba(8,5,13,0) 62%, rgba(168,85,247,0.24) 100%)',
  },
  shard: { position: 'absolute', borderRadius: 2, backgroundColor: '#896ABD', borderRightWidth: 1.5, borderColor: '#E9D5FF' },
  header: { width: '100%', maxWidth: 1040, alignSelf: 'center', paddingHorizontal: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderColor: colors.line },
  mark: { width: 105, height: 24 },
  brand: { flexShrink: 1, color: colors.ink, fontSize: 18, fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14 },
  back: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' },
  footer: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 16,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  footerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  footerMark: { width: 66, height: 15 },
  footerName: { color: '#D9CBE8', fontSize: 14, fontWeight: '600' },
  tagline: { color: colors.muted, fontSize: 13 },
});
