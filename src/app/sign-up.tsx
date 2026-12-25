import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthLayout, authStyles } from '@/components/AuthLayout';
import { Photo, PhotoButton } from '@/components/Avatar';
import { Button, ErrorText, Field, PasswordField } from '@/components/ui';
import { backend } from '@/lib/backend';
import { cleanName, errorText, parsePhone } from '@/lib/format';

const EMPTY = { lastName: '', firstName: '', email: '', phone: '', password: '', confirm: '' };

export default function SignUp() {
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = (key: keyof typeof EMPTY) => ({ value: form[key], onChangeText: (text: string) => setForm((f) => ({ ...f, [key]: text })) });

  async function submit() {
    if (busy) return;
    const email = form.email.trim().toLowerCase();
    const phone = parsePhone(form.phone);
    if (!cleanName(form.lastName) || !cleanName(form.firstName)) return setError('Овог, нэрээ оруулна уу.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Имэйл хаягаа зөв оруулна уу.');
    if (!phone) return setError('8 оронтой утасны дугаараа оруулна уу.');
    if (form.password.length < 8) return setError('Нууц үг 8-аас доошгүй тэмдэгттэй байна.');
    if (form.password !== form.confirm) return setError('Хоёр нууц үг таарахгүй байна.');
    setBusy(true);
    setError('');
    try {
      await backend.signUp({ fullName: cleanName(`${form.lastName} ${form.firstName}`), email, phone, password: form.password, photo });
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  return (
    <AuthLayout pill="Шинэ бүртгэл" title="Бүртгэлээ үүсгэнэ үү"
      subtitle="Дараа нь овог нэр, нууц үгээрээ нэвтэрнэ. Менежер эрх өгсний дараа апп нээгдэнэ.">
      <View style={authStyles.panel}>
        <View style={s.photo}>
          <Photo image={photo} size={72} />
          <View style={{ flex: 1 }}><PhotoButton title={photo ? 'Зураг солих' : 'Профайл зураг оруулах'} onPick={setPhoto} /></View>
        </View>
        <Field label="Овог" maxLength={49} autoCapitalize="words" autoCorrect={false} autoComplete="family-name" {...field('lastName')} />
        <Field label="Нэр" maxLength={49} autoCapitalize="words" autoCorrect={false} autoComplete="given-name" {...field('firstName')} />
        <Field label="Имэйл хаяг" maxLength={200} placeholder="ner@example.com" keyboardType="email-address" autoCapitalize="none"
          autoCorrect={false} autoComplete="email" {...field('email')} />
        <Field label="Утасны дугаар" maxLength={16} placeholder="99112233" keyboardType="phone-pad" autoComplete="tel" {...field('phone')} />
        <PasswordField label="Нууц үг (8-аас доошгүй тэмдэгт)" autoComplete="new-password" textContentType="newPassword" {...field('password')} />
        <PasswordField label="Нууц үгээ давтах" autoComplete="new-password" textContentType="newPassword" {...field('confirm')} />
        <ErrorText>{error}</ErrorText>
        <Button title="Бүртгэл үүсгэх" busy={busy} onPress={() => void submit()} />
        <Button kind="outline" title="Нэвтрэх хэсэг рүү буцах" disabled={busy}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))} />
      </View>
    </AuthLayout>
  );
}

const s = StyleSheet.create({ photo: { flexDirection: 'row', alignItems: 'center', gap: 16 } });
