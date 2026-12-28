import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Backdrop, BrandFooter, BrandHeader } from '@/components/brand';
import { Info, StaffDetailsCard } from '@/components/StaffDetails';
import { Button, ErrorText, ListState, PasswordField, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { errorText, formatDate, roleLabel } from '@/lib/format';
import { useProfile } from '@/lib/session';
import type { Profile } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

/** Зөвхөн менежерт: нэг ажилтны дэлгэрэнгүй мэдээлэл, нэвтрэх эрх. */
export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const isMe = useProfile().id === id;
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [person, branches] = await Promise.all([backend.getProfile(id), backend.listBranches()]);
    return { person, branch: branches.find((b) => b.id === person.branchId)?.name };
  }, [id]));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <BrandHeader title="Ажилтны мэдээлэл" onBack={() => (router.canGoBack() ? router.back() : router.replace('/staff'))} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[s.screen, { paddingBottom: 16 + insets.bottom }]}>
        {!data ? <ListState loading={!error} error={error} empty="" onRetry={() => void reload()} /> : (
          <>
            <View style={[s.card, s.head]}>
              <Avatar userId={id} size={72} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name}>{data.person.fullName || 'Нэргүй'}</Text>
                <Text style={s.meta}>{roleLabel[data.person.role]}{data.branch ? `, ${data.branch}` : ''}</Text>
                <Text style={s.meta}>Бүртгүүлсэн: {formatDate(data.person.createdAt)}</Text>
              </View>
            </View>
            {data.person.role === 'seller' && <Button title="Чат бичих" onPress={() => router.push(`/chat/${id}`)} />}
            <Login person={data.person} isMe={isMe} />
            <StaffDetailsCard person={data.person} />
          </>
        )}
        <View style={{ marginTop: 'auto' }}><BrandFooter /></View>
      </ScrollView>
    </View>
  );
}

function Login({ person, isMe }: { person: Profile; isMe: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [given, setGiven] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => { setOpen(false); setPassword(''); setError(''); };
  async function save() {
    if (password.length < 8) return setError('Нууц үг 8-аас доошгүй тэмдэгттэй байна.');
    setBusy(true);
    setError('');
    try {
      await backend.resetPassword(person.id, password);
      setGiven(password);
      close();
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }
  return (
    <View style={s.card}>
      <Text style={s.title}>Нэвтрэх эрх</Text>
      <Info label="Нэвтрэх имэйл хаяг" value={person.email} />
      <Info label={given ? 'Шинэ нууц үг (одоо л харагдана, ажилтанд хэлээрэй)' : 'Нууц үг'} value={given || 'Нууцлагдсан, харах боломжгүй'} />
      {!isMe && (open ? (
        <>
          <Text style={s.meta}>Хуучин нууц үг хүчингүй болж, ажилтан шинэ нууц үгээр дахин нэвтэрнэ.</Text>
          <PasswordField label="Шинэ нууц үг (8-аас доошгүй тэмдэгт)" autoComplete="off" value={password} onChangeText={setPassword} />
          <ErrorText>{error}</ErrorText>
          <Button title="Нууц үг солих" busy={busy} onPress={() => void save()} />
          <Button kind="outline" title="Болих" disabled={busy} onPress={close} />
        </>
      ) : <Button kind="outline" title="Шинэ нууц үг өгөх" onPress={() => { setGiven(''); setOpen(true); }} />)}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flexGrow: 1, padding: 16, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { gap: 12, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name: { fontSize: 20, fontWeight: '700', color: colors.ink },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted },
});
