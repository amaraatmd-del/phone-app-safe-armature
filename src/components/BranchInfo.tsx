import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';

import { backend } from '@/lib/backend';
import { errorText } from '@/lib/format';
import type { Branch } from '@/lib/types';
import { PhotoButton } from './Avatar';
import { Button, ErrorText, Field, colors } from './ui';

/** photoAt түлхүүрт орсон тул зураг солигдоход л дахин татна. */
const photos = new Map<string, Promise<string | null>>();
function loadPhoto(id: number, photoAt: string) {
  const key = `${id}:${photoAt}`;
  let photo = photos.get(key);
  if (!photo) {
    photo = backend.getBranchPhoto(id).catch(() => { photos.delete(key); return null; });
    photos.set(key, photo);
  }
  return photo;
}

/** Салбарын зураг. Оруулаагүй бол зай эзлэхгүй. */
export function BranchPhoto({ branch: { id, name, photoAt } }: { branch: Branch }) {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    if (!photoAt) return;
    let active = true;
    void loadPhoto(id, photoAt).then((loaded) => { if (active) setImage(loaded); });
    return () => { active = false; };
  }, [id, photoAt]);
  if (!photoAt) return null;
  return (
    <View style={s.photo}>
      {image && <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={`${name} зураг`} />}
    </View>
  );
}

function Line({ icon, text, missing }: { icon: ComponentProps<typeof Ionicons>['name']; text: string; missing: string }) {
  return (
    <View style={s.line}>
      <Ionicons name={icon} size={17} color={colors.primary} style={{ marginTop: 2 }} />
      <Text style={[s.text, !text && { color: colors.muted }]}>{text || missing}</Text>
    </View>
  );
}

/** Байршил, цагийн хуваарь, борлуулагч, утас. */
export function BranchLines({ branch }: { branch: Branch }) {
  return (
    <View style={{ gap: 7 }}>
      <Line icon="location-outline" text={branch.address} missing="Байршил оруулаагүй" />
      <Line icon="time-outline" text={branch.hours} missing="Цагийн хуваарь оруулаагүй" />
      <Line icon="person-outline" text={branch.sellers.join(', ')} missing="Борлуулагч бүртгээгүй" />
      {!!branch.phone && <Line icon="call-outline" text={branch.phone} missing="" />}
    </View>
  );
}

/** Салбарын дэлгэцийн дээд карт. Менежер эндээс мэдээллийг засна. */
export function BranchPanel({ branch, canEdit, canUse, onSaved }: {
  branch: Branch; canEdit: boolean; canUse: boolean; onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<Pick<Branch, 'name' | 'address' | 'phone' | 'hours'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!form) return;
    if (!form.name.trim()) return setError('Салбарын нэр оруулна уу.');
    setBusy(true);
    setError('');
    try {
      await backend.setBranch({
        id: branch.id, name: form.name.trim(), address: form.address.trim(), phone: form.phone.trim(), hours: form.hours.trim(),
      });
      await onSaved();
      setForm(null);
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  async function changePhoto(image: string) {
    setError('');
    try {
      await backend.setBranchPhoto(branch.id, image);
      await onSaved();
    } catch (e) { setError(errorText(e)); }
  }

  if (form) {
    const field = (key: keyof typeof form) => ({ value: form[key], onChangeText: (text: string) => setForm({ ...form, [key]: text }) });
    return (
      <View style={s.panel}>
        <Field label="Салбарын нэр" maxLength={100} {...field('name')} />
        <Field label="Байршил" maxLength={300} placeholder="Дүүрэг, хороо, гудамж" {...field('address')} />
        <Field label="Цагийн хуваарь" maxLength={200} placeholder="Даваа-Баасан 09:00-18:00" {...field('hours')} />
        <Field label="Утас" maxLength={50} keyboardType="phone-pad" {...field('phone')} />
        <Text style={s.hint}>Борлуулагчийг «Ажилтан» цэснээс салбарт бүртгэнэ.</Text>
        <ErrorText>{error}</ErrorText>
        <Button title="Хадгалах" busy={busy} onPress={() => void save()} />
        <Button kind="outline" title="Болих" disabled={busy} onPress={() => { setForm(null); setError(''); }} />
      </View>
    );
  }
  const dial = branch.phone.split(/[,;/]/)[0].replace(/[^\d+]/g, '');
  return (
    <View style={s.panel}>
      <BranchPhoto branch={branch} />
      <BranchLines branch={branch} />
      {(!!dial || canEdit) && (
        <View style={s.actions}>
          {!!dial && <Button kind="outline" title="Залгах" style={s.action} onPress={() => { Linking.openURL(`tel:${dial}`).catch(() => setError('Залгах боломжгүй байна.')); }} />}
          {canEdit && (
            <Button kind="outline" title="Мэдээлэл засах" style={s.action}
              onPress={() => setForm({ name: branch.name, address: branch.address, phone: branch.phone, hours: branch.hours })} />
          )}
        </View>
      )}
      {canUse && <PhotoButton shape="branch" title={branch.photoAt ? 'Салбарын зураг солих' : 'Салбарын зураг оруулах'} onPick={changePhoto} />}
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

const s = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.field },
  line: { flexDirection: 'row', gap: 10 },
  text: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  hint: { fontSize: 14, color: colors.muted },
  panel: { gap: 14, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: { flexGrow: 1 },
});
