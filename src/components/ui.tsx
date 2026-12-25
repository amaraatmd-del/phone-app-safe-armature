import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';

import { statusLabel } from '@/lib/format';
import type { OrderStatus, SaleStatus } from '@/lib/types';

export const colors = {
  bg: '#08050D', surface: 'rgba(28,21,40,0.82)', solid: '#130D1C', field: 'rgba(255,255,255,0.08)',
  ink: '#FFFFFF', muted: '#B9B0C6', line: 'rgba(255,255,255,0.16)', fieldLine: 'rgba(255,255,255,0.32)', placeholder: '#978DA6',
  primary: '#D8B4FE', onPrimary: '#1A0B2E', danger: '#FF9C94', ok: '#7FE3A9', wait: '#FFC76F',
};

export function Button({ title, onPress, kind = 'primary', busy, disabled, icon, style }: {
  title: string; onPress: () => void; kind?: 'primary' | 'outline' | 'danger';
  busy?: boolean; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'primary' ? colors.onPrimary : kind === 'danger' ? colors.danger : colors.ink;
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [
        s.button, kind === 'primary' ? s.primary : s.outline, (pressed || off) && { opacity: 0.6 }, style,
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Text style={[s.buttonText, { color: fg }]}>{title}</Text></>}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.placeholder} style={[s.input, style]} {...props} />
    </View>
  );
}

export function PasswordField({ label, ...props }: TextInputProps & { label: string }) {
  const [shown, setShown] = useState(false);
  return (
    <View>
      <Field label={label} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} maxLength={72} style={{ paddingRight: 52 }} {...props} />
      <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Нууц үгийг нуух' : 'Нууц үгийг харах'} style={s.eye} onPress={() => setShown(!shown)}>
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
      </Pressable>
    </View>
  );
}

export const ErrorText = ({ children }: { children?: string }) =>
  children ? <Text accessibilityRole="alert" style={s.error}>{children}</Text> : null;

export function Loading() {
  return <View style={s.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
}

/** Эхний ачаалал, алдаа, хоосон төлөв. */
export function ListState({ loading, error, empty, onRetry }: {
  loading: boolean; error: string; empty: string; onRetry: () => void;
}) {
  if (error) {
    return <View style={s.center}><ErrorText>{error}</ErrorText><Button kind="outline" title="Дахин оролдох" onPress={onRetry} /></View>;
  }
  return loading ? <Loading /> : <View style={s.center}><Text style={s.muted}>{empty}</Text></View>;
}

/** Арматурын хөндлөн огтлол: дугуйн хэмжээ нь диаметртэйгээ пропорционал. */
export function RebarDot({ diameter }: { diameter: number }) {
  const size = 8 + diameter * 0.9;
  return (
    <View style={s.dotBox}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#896ABD', borderWidth: 2, borderColor: '#E9D5FF' }} />
    </View>
  );
}

const statusColor: Record<OrderStatus | SaleStatus, [string, string]> = {
  pending: [colors.wait, 'rgba(255,199,111,0.16)'], approved: ['#A9CFFF', 'rgba(120,175,255,0.18)'], received: [colors.ok, 'rgba(127,227,169,0.16)'],
  done: [colors.ok, 'rgba(127,227,169,0.16)'], voided: [colors.muted, 'rgba(255,255,255,0.10)'],
  rejected: [colors.danger, 'rgba(255,156,148,0.16)'], cancelled: [colors.muted, 'rgba(255,255,255,0.10)'],
};
export function StatusTag({ status }: { status: OrderStatus | SaleStatus }) {
  const [fg, bg] = statusColor[status];
  return <Text style={[s.tag, { color: fg, backgroundColor: bg }]}>{statusLabel[status]}</Text>;
}

export function Segments<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return (
    <View style={s.segments}>
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: o.value === value }}
          style={[s.segment, o.value === value && { backgroundColor: colors.primary }]} onPress={() => onChange(o.value)}>
          <Text style={[s.segmentText, o.value === value && { color: colors.onPrimary }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segment: { flexGrow: 1, minHeight: 44, borderRadius: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  segmentText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  button: { minHeight: 48, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primary: { backgroundColor: colors.primary },
  outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.fieldLine },
  buttonText: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.fieldLine, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: colors.ink, backgroundColor: colors.field },
  eye: { position: 'absolute', right: 2, bottom: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  center: { flexGrow: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  muted: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  dotBox: { width: 42, alignItems: 'center', justifyContent: 'center' },
  tag: { fontSize: 13, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, overflow: 'hidden' },
});
