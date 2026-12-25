import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { backend } from '@/lib/backend';
import { pickPhoto, type PhotoShape } from '@/lib/photo';
import { Button, ErrorText, colors } from './ui';

/** Жагсаалт 20 секунд тутам шинэчлэгдэхэд зургийг дахин татахгүй. */
const cache = new Map<string, Promise<string | null>>();
export const forgetPhoto = (userId: string) => cache.delete(userId);
function loadPhoto(userId: string) {
  let photo = cache.get(userId);
  if (!photo) {
    photo = backend.getPhoto(userId).catch(() => { cache.delete(userId); return null; });
    cache.set(userId, photo);
  }
  return photo;
}

export function Photo({ image, size }: { image: string | null; size: number }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return image
    ? <Image source={{ uri: image }} style={shape} accessibilityLabel="Профайл зураг" />
    : <View style={[shape, s.empty]}><Ionicons name="person" size={size * 0.5} color={colors.primary} /></View>;
}

export function Avatar({ userId, size }: { userId: string; size: number }) {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void loadPhoto(userId).then((photo) => { if (active) setImage(photo); });
    return () => { active = false; };
  }, [userId]);
  return <Photo image={image} size={size} />;
}

export function PhotoButton({ title, shape = 'profile', onPick }: {
  title: string; shape?: PhotoShape; onPick: (image: string) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function pick() {
    setBusy(true);
    setError('');
    try {
      const image = await pickPhoto(shape);
      if (image) await onPick(image);
    } catch (e) {
      console.warn(e);
      setError('Зургийг нээж чадсангүй. Өөр зураг сонгоно уу.');
    }
    setBusy(false);
  }
  return (
    <View style={{ gap: 6 }}>
      <Button kind="outline" title={title} busy={busy} onPress={() => void pick()} />
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

const s = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field, borderWidth: 1, borderColor: colors.line },
});
