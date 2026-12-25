import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { BrandFooter } from '@/components/brand';
import { Button, ErrorText, colors } from '@/components/ui';
import { backend, isDemo } from '@/lib/backend';
import { demoReset } from '@/lib/demoBackend';
import { errorText, localPhone, roleLabel } from '@/lib/format';
import { useProfile } from '@/lib/session';

export default function ProfileScreen() {
  const profile = useProfile();
  const [error, setError] = useState('');
  return (
    <ScrollView contentContainerStyle={s.screen}>
      <View style={s.card}>
        <Text style={s.name}>{profile.fullName || localPhone(profile.phone) || 'Хэрэглэгч'}</Text>
        {!!profile.fullName && !!profile.phone && <Text style={s.meta}>{localPhone(profile.phone)}</Text>}
        <Text style={s.meta}>{roleLabel[profile.role]}{profile.branchId ? `, Салбар №${profile.branchId}` : ''}</Text>
      </View>
      {isDemo && (
        <>
          <Text style={s.meta}>Туршилтын горим: өгөгдөл жинхэнэ биш, зөвхөн энэ төхөөрөмж дээр хадгалагдана.</Text>
          <Button kind="danger" title="Туршилтыг эхнээс нь эхлэх" onPress={() => void demoReset()} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <Button kind="outline" title="Гарах" onPress={() => { backend.signOut().catch((e) => setError(errorText(e))); }} />
      <View style={{ marginTop: 'auto' }}><BrandFooter /></View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flexGrow: 1, padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 18, gap: 4 },
  name: { fontSize: 20, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 15, color: colors.muted },
});
