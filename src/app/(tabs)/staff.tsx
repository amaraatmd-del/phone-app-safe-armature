import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { listFooter } from '@/components/brand';
import { Button, ErrorText, Field, ListState, Segments, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { errorText, localPhone, roleLabel } from '@/lib/format';
import { useProfile } from '@/lib/session';
import type { Branch, Profile, Role } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export default function Staff() {
  const { data, error, refreshing, refresh, reload } = useLoad(
    useCallback(async () => {
      const [staff, branches] = await Promise.all([backend.listStaff(), backend.listBranches()]);
      // Эрх хүлээж буй хүмүүс эхэндээ.
      return { branches, staff: staff.sort((a, b) => Number(b.role === 'new') - Number(a.role === 'new')) };
    }, []),
  );
  return (
    <FlatList
      data={data?.staff} keyExtractor={(p) => p.id} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled"
      refreshing={refreshing} onRefresh={() => void refresh()} {...listFooter}
      ListHeaderComponent={data && error ? <ErrorText>{error}</ErrorText> : undefined}
      ListEmptyComponent={<ListState loading={!data} error={error} empty="Ажилтан алга." onRetry={() => void reload()} />}
      renderItem={({ item }) => <StaffCard person={item} branches={data!.branches} onDone={reload} />}
    />
  );
}

function StaffCard({ person, branches, onDone }: { person: Profile; branches: Branch[]; onDone: () => Promise<void> }) {
  const isMe = useProfile().id === person.id;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('seller');
  const [branchId, setBranchId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = () => {
    setName(person.fullName);
    setRole(person.role === 'new' ? 'seller' : person.role);
    setBranchId(person.branchId ? String(person.branchId) : '');
    setError('');
    setEditing(true);
  };
  async function save() {
    if (role === 'seller' && !branchId) return setError('Салбар сонгоно уу.');
    setBusy(true);
    setError('');
    try {
      await backend.setStaff({ id: person.id, fullName: name.trim(), role, branchId: role === 'seller' ? Number(branchId) : null });
      await onDone();
      setEditing(false);
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }
  const branch = branches.find((b) => b.id === person.branchId);

  return (
    <View style={s.card}>
      <Text style={s.name}>{person.fullName || localPhone(person.phone) || 'Нэргүй'}</Text>
      {!!person.phone && <Text style={s.meta}>{localPhone(person.phone)}</Text>}
      <Text style={[s.meta, person.role === 'new' && { color: colors.wait, fontWeight: '600' }]}>
        {roleLabel[person.role]}{branch ? `, ${branch.name}` : ''}
      </Text>
      {editing ? (
        <>
          <Field label="Нэр" value={name} onChangeText={setName} maxLength={100} />
          <Text style={s.label}>Эрх</Text>
          <Segments value={role} onChange={setRole}
            options={(['seller', 'admin', 'new'] as const).map((value) => ({ value, label: roleLabel[value] }))} />
          {role === 'seller' && (
            <>
              <Text style={s.label}>Салбар</Text>
              <Segments value={branchId} onChange={setBranchId} options={branches.map((b) => ({ value: String(b.id), label: b.name }))} />
            </>
          )}
          <ErrorText>{error}</ErrorText>
          <Button title="Хадгалах" busy={busy} onPress={() => void save()} />
          <Button kind="outline" title="Болих" disabled={busy} onPress={() => setEditing(false)} />
        </>
      ) : (
        !isMe && <Button kind={person.role === 'new' ? 'primary' : 'outline'} title={person.role === 'new' ? 'Эрх өгөх' : 'Өөрчлөх'} onPress={start} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 8 },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, marginTop: 4 },
});
