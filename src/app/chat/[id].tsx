import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Backdrop, BrandHeader } from '@/components/brand';
import { ChatMedia } from '@/components/ChatMedia';
import { Button, ErrorText, ListState, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import { pickChatMedia } from '@/lib/chatMedia';
import { errorText, formatDate, newRequestKey } from '@/lib/format';
import { useProfile } from '@/lib/session';
import { AppError, type LocalMedia, type Message } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

const PAGE = 50;

/** Нэг борлуулагч менежертэй ярих чат. `id` нь борлуулагчийн id. */
export default function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const me = useProfile();
  const isAdmin = me.role === 'admin';
  const allowed = isAdmin || me.id === id;
  const [limit, setLimit] = useState(PAGE);
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [messages, person] = await Promise.all([
      allowed ? backend.listMessages(id, limit) : [], isAdmin && !name ? backend.getProfile(id) : null,
    ]);
    return { messages, name: person?.fullName };
  }, [id, limit, allowed, isAdmin, name]), 4_000);

  const lastId = data?.messages.at(-1)?.id ?? 0;
  useEffect(() => {
    if (lastId) backend.markRead(id, lastId).catch((e) => console.warn(e));
  }, [id, lastId]);

  const scroll = useRef<ScrollViewInstance>(null);
  /** Хуучин мессеж уншиж байхад шинэ мессеж доош үсэргэхгүй. */
  const atEnd = useRef(true);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop still />
      <BrandHeader title={isAdmin ? name ?? data?.name ?? 'Чат' : 'Менежертэй чат'} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      {!allowed ? <ListState loading={false} error="" empty="Зөвхөн өөрийн чатыг харна." onRetry={() => void reload()} /> : (
        <>
          <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" scrollEventThrottle={100}
            onScroll={({ nativeEvent: e }) => { atEnd.current = e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - 80; }}
            onContentSizeChange={() => { if (atEnd.current) scroll.current?.scrollToEnd({ animated: false }); }}
            onLayout={() => { if (atEnd.current) scroll.current?.scrollToEnd({ animated: false }); }}>
            {!data ? <ListState loading={!error} error={error} empty="" onRetry={() => void reload()} /> : (
              <>
                {data.messages.length >= limit && <Button kind="outline" title="Өмнөх мессежүүд" onPress={() => { atEnd.current = false; setLimit(limit + PAGE); }} />}
                {!data.messages.length && <Text style={s.empty}>Мессеж алга. Доор бичиж эхлээрэй.</Text>}
                {data.messages.map((m) => <Bubble key={m.id} message={m} mine={m.senderId === me.id} />)}
                <ErrorText>{error}</ErrorText>
              </>
            )}
          </ScrollView>
          <Composer sellerId={id} onSent={() => { atEnd.current = true; return reload(); }} />
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function Bubble({ message: m, mine }: { message: Message; mine: boolean }) {
  return (
    <View style={[s.bubble, mine ? s.mine : s.theirs]}>
      {!mine && <Text style={s.sender}>{m.senderName}</Text>}
      {m.mediaPath && m.mediaType && <ChatMedia path={m.mediaPath} type={m.mediaType} />}
      {!!m.body && <Text selectable style={s.body}>{m.body}</Text>}
      <Text style={s.time}>{formatDate(m.createdAt)}</Text>
    </View>
  );
}

function Composer({ sellerId, onSent }: { sellerId: string; onSent: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [media, setMedia] = useState<LocalMedia | null>(null);
  /** Агуулга өөрчлөгдөх хүртэл хэвээр: сүлжээ тасарсны дараа дахин илгээхэд давхардахгүй. */
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [busy, setBusy] = useState<'pick' | 'send' | null>(null);
  const [error, setError] = useState('');
  const change = (next: { text?: string; media?: LocalMedia | null }) => {
    if (next.text !== undefined) setText(next.text);
    if (next.media !== undefined) setMedia(next.media);
    setRequestKey(newRequestKey());
    setError('');
  };
  async function pick() {
    setBusy('pick');
    setError('');
    try {
      const picked = await pickChatMedia();
      if (picked) change({ media: picked });
    } catch (e) {
      console.warn(e);
      setError(e instanceof AppError ? e.message : 'Файлыг нээж чадсангүй. Өөр файл сонгоно уу.');
    }
    setBusy(null);
  }
  const ready = !!text.trim() || !!media;
  async function send() {
    if (busy || !ready) return;
    setBusy('send');
    setError('');
    try {
      await backend.sendMessage({ requestKey, sellerId, body: text.trim(), media });
      change({ text: '', media: null });
      await onSent();
    } catch (e) { setError(errorText(e)); }
    setBusy(null);
  }
  return (
    <SafeAreaView edges={['bottom']} style={s.composer}>
      <View style={s.composerIn}>
        <ErrorText>{error}</ErrorText>
        {media && (
          <View style={s.attached}>
            {media.type === 'image' ? <Image source={{ uri: media.uri }} style={s.thumb} alt="Илгээх зураг" /> : <View style={s.thumb}><Ionicons name="videocam" size={24} color={colors.primary} /></View>}
            <Text style={s.attachedText}>{busy === 'send' ? 'Илгээж байна, түр хүлээнэ үү…' : media.type === 'image' ? 'Зураг бэлэн' : 'Бичлэг бэлэн'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Файлыг болих" disabled={!!busy} hitSlop={8} onPress={() => change({ media: null })}>
              <Ionicons name="close-circle" size={26} color={colors.muted} />
            </Pressable>
          </View>
        )}
        <View style={s.inputRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Зураг, бичлэг хавсаргах" disabled={!!busy} style={s.round} onPress={() => void pick()}>
            {busy === 'pick' ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="image-outline" size={24} color={colors.primary} />}
          </Pressable>
          <TextInput accessibilityLabel="Мессеж" placeholder="Мессеж бичих" placeholderTextColor={colors.placeholder} style={s.input}
            multiline maxLength={2000} editable={busy !== 'send'} value={text} onChangeText={(t) => change({ text: t })} />
          <Pressable accessibilityRole="button" accessibilityLabel="Илгээх" accessibilityState={{ disabled: !ready || !!busy }} disabled={!ready || !!busy}
            style={[s.round, s.send, (!ready || !!busy) && { opacity: 0.5 }]} onPress={() => void send()}>
            {busy === 'send' ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="send" size={20} color={colors.onPrimary} />}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  list: { flexGrow: 1, justifyContent: 'flex-end', padding: 16, gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' },
  empty: { fontSize: 15, color: colors.muted, textAlign: 'center', paddingVertical: 24 },
  bubble: { maxWidth: '82%', gap: 6, padding: 12, borderRadius: 18, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#3B2560', borderColor: '#5E4290', borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.line, borderBottomLeftRadius: 6 },
  sender: { fontSize: 13, fontWeight: '700', color: colors.primary },
  body: { fontSize: 16, lineHeight: 22, color: colors.ink },
  time: { fontSize: 12, color: colors.muted, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  composer: { backgroundColor: colors.solid, borderTopWidth: 1, borderColor: colors.line },
  composerIn: { gap: 8, padding: 10, width: '100%', maxWidth: 720, alignSelf: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1, minHeight: 46, maxHeight: 130, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, borderWidth: 1, borderColor: colors.fieldLine,
    backgroundColor: colors.field, color: colors.ink, fontSize: 16,
  },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  send: { backgroundColor: colors.primary },
  attached: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  attachedText: { flex: 1, fontSize: 14, color: colors.ink },
  thumb: { width: 52, height: 52, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
});
