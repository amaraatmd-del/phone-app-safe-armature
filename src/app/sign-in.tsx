import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { AuthLayout, authStyles } from '@/components/AuthLayout';
import { Button, ErrorText, Field, PasswordField } from '@/components/ui';
import { backend, isDemo } from '@/lib/backend';
import { DEMO_PASSWORD, demoSignIn } from '@/lib/demoBackend';
import { cleanName, errorText } from '@/lib/format';

export default function SignIn() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (busy) return;
    if (!cleanName(name) || !password) return setError('Овог нэр, нууц үгээ оруулна уу.');
    setBusy(true);
    setError('');
    try { await backend.signIn(cleanName(name), password); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  return (
    <AuthLayout pill="Тавтай морил" title="Бүх салбарын арматур нэг дор"
      subtitle="Үлдэгдлээ харж, борлуулалтаа бүртгэж, нэмэлт арматураа захиална.">
      <View style={authStyles.panel}>
        <Field label="Овог нэр" value={name} onChangeText={setName} placeholder="Жишээ: Бат Болд" maxLength={100}
          autoCapitalize="words" autoCorrect={false} autoComplete="username" textContentType="username" />
        <PasswordField label="Нууц үг" value={password} onChangeText={setPassword}
          autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
        <ErrorText>{error}</ErrorText>
        <Button title="Нэвтрэх" busy={busy} onPress={() => void submit()} />
        <Button kind="outline" title="Шинэ бүртгэл үүсгэх" disabled={busy} onPress={() => router.push('/sign-up')} />
      </View>
      {isDemo && (
        <View style={{ gap: 10 }}>
          <Text style={authStyles.hint}>Туршилтын горим. Өгөгдөл жинхэнэ биш. Нэр: Туршилтын Менежер, нууц үг: {DEMO_PASSWORD}</Text>
          <Button kind="outline" title="Борлуулагчаар үзэх" onPress={() => demoSignIn('seller')} />
          <Button kind="outline" title="Менежерээр үзэх" onPress={() => demoSignIn('admin')} />
        </View>
      )}
    </AuthLayout>
  );
}
