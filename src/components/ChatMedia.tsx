import Ionicons from '@expo/vector-icons/Ionicons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { backend } from '@/lib/backend';
import type { MediaType } from '@/lib/types';
import { colors } from './ui';

/** Чат доторх зураг, бичлэг. Дарахад бүтэн дэлгэцээр нээгдэнэ; бичлэг зөвхөн тэгэхэд татагдана. */
export function ChatMedia({ path, type }: { path: string; type: MediaType }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    backend.mediaUrl(path).then((u) => { if (active) setUrl(u); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [path, attempt]);

  async function show() {
    if (failed) { setFailed(false); setAttempt((n) => n + 1); return; }
    // Чат удаан нээлттэй байвал хуучин холбоос хүчингүй болсон байж болно.
    try { setUrl(await backend.mediaUrl(path)); setOpen(true); } catch { setFailed(true); }
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={type === 'image' ? 'Зураг нээх' : 'Бичлэг үзэх'} style={s.tile} onPress={() => void show()}>
        {failed ? <Text style={s.text}>Нээж чадсангүй. Дарж дахин оролдоно уу.</Text>
          : type === 'video' ? <><Ionicons name="play-circle" size={56} color={colors.primary} /><Text style={s.text}>Бичлэг үзэх</Text></>
          : url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} alt="Чатын зураг" />
          : <ActivityIndicator color={colors.primary} />}
      </Pressable>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Хаах" style={s.close} onPress={() => setOpen(false)}>
            <Ionicons name="close" size={26} color={colors.ink} />
          </Pressable>
          {open && (type === 'video' ? <Player url={url} />
            : <Image source={{ uri: url }} style={{ flex: 1 }} resizeMode="contain" alt="Чатын зураг" />)}
        </SafeAreaView>
      </Modal>
    </>
  );
}

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const listener = player.addListener('statusChange', ({ status }) => setFailed(status === 'error'));
    // Вэбэд тоглуулагч дэлгэцтэй холбогдсоны дараа л эхэлнэ.
    player.play();
    return () => listener.remove();
  }, [player]);
  return (
    <View style={{ flex: 1 }}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls playsInline />
      {failed && <Text style={[s.text, { padding: 20 }]}>Энэ төхөөрөмж бичлэгийг тоглуулж чадсангүй.</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  tile: {
    width: 220, height: 220, maxWidth: '100%', borderRadius: 14, overflow: 'hidden', gap: 6, padding: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.solid,
  },
  text: { fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  close: { alignSelf: 'flex-end', width: 48, height: 48, margin: 8, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
});
