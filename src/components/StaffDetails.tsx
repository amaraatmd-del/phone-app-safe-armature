import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { backend } from '@/lib/backend';
import { ageOf, emptyDetails, genders, maritals, parseDate, splitName } from '@/lib/details';
import { errorText, localPhone } from '@/lib/format';
import type { Profile, StaffDetails } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { Button, ErrorText, Field, Loading, Segments, colors } from './ui';

const labelOf = (options: readonly { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label ?? '';

export function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.info}>
      <Text style={s.label}>{label}</Text>
      <Text selectable style={[s.value, !value && { color: colors.muted }]}>{value || 'Бөглөөгүй'}</Text>
    </View>
  );
}

/** Ажилтны хувийн мэдээлэл: өөрт нь болон менежерт харагдана. */
export function StaffDetailsCard({ person }: { person: Profile }) {
  const { data, error, reload } = useLoad(useCallback(async () => (await backend.getDetails(person.id)) ?? emptyDetails, [person.id]));
  const [editing, setEditing] = useState(false);
  const { lastName, firstName } = splitName(person.fullName);
  return (
    <View style={s.card}>
      <Text style={s.title}>Хувийн мэдээлэл</Text>
      <ErrorText>{error}</ErrorText>
      {!data ? (error ? <Button kind="outline" title="Дахин оролдох" onPress={() => void reload()} /> : <Loading />) : editing ? (
        <DetailsForm userId={person.id} details={data} onCancel={() => setEditing(false)}
          onSaved={async () => { await reload(); setEditing(false); }} />
      ) : (
        <>
          <Info label="Овог" value={lastName} />
          <Info label="Нэр" value={firstName} />
          <Info label="Нас" value={data.birthDate ? `${ageOf(data.birthDate)} нас (${data.birthDate.replaceAll('-', '.')})` : ''} />
          <Info label="Хүйс" value={labelOf(genders, data.gender)} />
          <Info label="Утас" value={person.phone ? localPhone(person.phone) : ''} />
          <Info label="Имэйл" value={person.email} />
          <Info label="Гэрийн хаяг" value={data.address} />
          <Info label="Гэр бүлийн байдал" value={labelOf(maritals, data.marital)} />
          <Info label="Ам бүлийн тоо" value={data.familySize ? String(data.familySize) : ''} />
          <Info label="Яаралтай үед холбогдох хүн" value={data.emergency} />
          <Button kind="outline" title="Мэдээлэл засах" onPress={() => setEditing(true)} />
        </>
      )}
    </View>
  );
}

function DetailsForm({ userId, details, onSaved, onCancel }: {
  userId: string; details: StaffDetails; onSaved: () => Promise<void>; onCancel: () => void;
}) {
  const [form, setForm] = useState({ ...details, birthDate: details.birthDate ?? '', familySize: details.familySize ? String(details.familySize) : '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  async function save() {
    const birthDate = form.birthDate.trim() ? parseDate(form.birthDate) : null;
    const age = birthDate ? ageOf(birthDate) : null;
    if (form.birthDate.trim() && (age === null || age < 14 || age >= 100)) return setError('Төрсөн огноогоо зөв оруулна уу. Жишээ: 1998.05.12');
    const familySize = form.familySize.trim() ? Number(form.familySize) : null;
    if (familySize !== null && !(Number.isInteger(familySize) && familySize >= 1 && familySize <= 30)) return setError('Ам бүлийн тоог 1-30 хооронд оруулна уу.');
    setBusy(true);
    setError('');
    try {
      await backend.setDetails(userId, { ...form, birthDate, familySize, address: form.address.trim(), emergency: form.emergency.trim() });
      await onSaved();
    } catch (e) { setError(errorText(e)); setBusy(false); }
  }
  return (
    <>
      <Field label="Төрсөн огноо (жил.сар.өдөр)" placeholder="1998.05.12" maxLength={10} keyboardType="numbers-and-punctuation"
        value={form.birthDate} onChangeText={(birthDate) => set({ birthDate })} />
      <Text style={s.fieldLabel}>Хүйс</Text>
      <Segments value={form.gender} options={[...genders]} onChange={(gender) => set({ gender })} />
      <Field label="Гэрийн хаяг" placeholder="Дүүрэг, хороо, байр, тоот" maxLength={300} value={form.address} onChangeText={(address) => set({ address })} />
      <Text style={s.fieldLabel}>Гэр бүлийн байдал</Text>
      <Segments value={form.marital} options={[...maritals]} onChange={(marital) => set({ marital })} />
      <Field label="Ам бүлийн тоо" maxLength={2} keyboardType="number-pad" value={form.familySize} onChangeText={(familySize) => set({ familySize })} />
      <Field label="Яаралтай үед холбогдох хүн" placeholder="Нэр, хэн болох, утас" maxLength={200} value={form.emergency} onChangeText={(emergency) => set({ emergency })} />
      <ErrorText>{error}</ErrorText>
      <Button title="Хадгалах" busy={busy} onPress={() => void save()} />
      <Button kind="outline" title="Болих" disabled={busy} onPress={onCancel} />
    </>
  );
}

const s = StyleSheet.create({
  card: { gap: 12, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  info: { gap: 2, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.line },
  label: { fontSize: 13, color: colors.muted },
  value: { fontSize: 16, lineHeight: 22, color: colors.ink },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: colors.ink },
});
