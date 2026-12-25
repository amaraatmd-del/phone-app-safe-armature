import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, BrandFooter, BrandHeader } from '@/components/brand';
import { Button, ErrorText, Field, colors } from '@/components/ui';
import { backend, isDemo } from '@/lib/backend';
import { DEMO_CODE, demoSignIn } from '@/lib/demoBackend';
import { errorText, toE164 } from '@/lib/format';

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 900;
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    setError('');
    try { await action(); } catch (e) { setError(errorText(e)); } finally { setBusy(''); }
  }
  const sendCode = () => {
    const number = toE164(phone);
    if (!number) return setError('8 оронтой утасны дугаараа оруулна уу.');
    void run('phone', async () => { await backend.sendCode(number); setSentTo(number); setCode(''); });
  };

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <BrandHeader />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: 16 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          <View style={[s.main, wide && s.mainWide]}>
            <View style={[s.intro, wide && { flex: 1 }]}>
              <Text style={s.pill}>Тавтай морил</Text>
              <Text accessibilityRole="header" style={[s.title, wide && s.titleWide]}>Бүх салбарын арматур нэг дор</Text>
              <Text style={s.subtitle}>Үлдэгдлээ харж, борлуулалтаа бүртгэж, нэмэлт арматураа захиална.</Text>
            </View>
            <View style={[s.side, wide && { flex: 1 }]}>
              <View style={s.panel}>
                {sentTo ? (
                  <>
                    <Text style={s.text}>{sentTo} дугаарт ирсэн 6 оронтой кодыг оруулна уу.</Text>
                    <Field label="Баталгаажуулах код" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
                      keyboardType="number-pad" maxLength={6} autoFocus textContentType="oneTimeCode" autoComplete="sms-otp" />
                    <Button title="Нэвтрэх" busy={busy === 'code'} disabled={code.length !== 6 || !!busy}
                      onPress={() => void run('code', () => backend.verifyCode(sentTo, code))} />
                    <Button kind="outline" title="Дугаараа солих" disabled={!!busy} onPress={() => { setSentTo(''); setError(''); }} />
                  </>
                ) : (
                  <>
                    <Field label="Утасны дугаар" value={phone} onChangeText={setPhone} placeholder="99112233"
                      keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} />
                    <Button title="Код авах" busy={busy === 'phone'} disabled={!!busy} onPress={sendCode} />
                    <Text style={s.or}>эсвэл</Text>
                    <Button kind="outline" title="Google-ээр нэвтрэх" busy={busy === 'google'} disabled={!!busy}
                      icon={<FontAwesome name="google" size={20} color={colors.ink} />}
                      onPress={() => void run('google', () => backend.signInWithProvider('google'))} />
                    <Button kind="outline" title="Facebook-ээр нэвтрэх" busy={busy === 'facebook'} disabled={!!busy}
                      icon={<FontAwesome name="facebook-square" size={20} color="#7FB2FF" />}
                      onPress={() => void run('facebook', () => backend.signInWithProvider('facebook'))} />
                  </>
                )}
                <ErrorText>{error}</ErrorText>
              </View>
              {isDemo && (
                <View style={s.demo}>
                  <Text style={s.demoText}>Туршилтын горим. Өгөгдөл жинхэнэ биш, SMS код: {DEMO_CODE}</Text>
                  <Button kind="outline" title="Борлуулагчаар үзэх" onPress={() => demoSignIn('seller')} />
                  <Button kind="outline" title="Менежерээр үзэх" onPress={() => demoSignIn('admin')} />
                </View>
              )}
            </View>
          </View>
          <BrandFooter />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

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
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 20, gap: 14 },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  or: { textAlign: 'center', color: colors.muted, fontSize: 14 },
  demo: { gap: 10 },
  demoText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
