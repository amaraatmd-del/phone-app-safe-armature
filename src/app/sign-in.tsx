import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { AuthLayout, authStyles } from '@/components/AuthLayout';
import { Button, ErrorText, Field, PasswordField } from '@/components/ui';
import { backend, isDemo } from '@/lib/backend';
import { DEMO_PASSWORD, demoSignIn } from '@/lib/demoBackend';
import { errorText, parseEmail } from '@/lib/format';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (busy) return;
    const address = parseEmail(email);
    if (!address) return setError('Имэйл хаягаа зөв оруулна уу.');
    if (!password) return setError('Нууц үгээ оруулна уу.');
    setBusy(true);
    setError('');
    try { await backend.signIn(address, password); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  return (
    <AuthLayout pill="Тавтай морил" title="Бүх салбарын арматур нэг дор"
      subtitle="Үлдэгдлээ харж, борлуулалтаа бүртгэж, нэмэлт арматураа захиална.">
      <View style={authStyles.panel}>
        <Field label="Имэйл хаяг" value={email} onChangeText={setEmail} placeholder="ner@example.com" maxLength={200}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
        <PasswordField label="Нууц үг" value={password} onChangeText={setPassword}
          autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
        <ErrorText>{error}</ErrorText>
        <Button title="Нэвтрэх" busy={busy} onPress={() => void submit()} />
        <Button kind="outline" title="Шинэ бүртгэл үүсгэх" disabled={busy} onPress={() => router.push('/sign-up')} />
      </View>
      {isDemo && (
        <View style={{ gap: 10 }}>
          <Text style={authStyles.hint}>Туршилтын горим. Өгөгдөл жинхэнэ биш. Имэйл: admin@example.com, нууц үг: {DEMO_PASSWORD}</Text>
          <Button kind="outline" title="Борлуулагчаар үзэх" onPress={() => demoSignIn('seller')} />
          <Button kind="outline" title="Менежерээр үзэх" onPress={() => demoSignIn('admin')} />
        </View>
      )}
    </AuthLayout>
  );
}
