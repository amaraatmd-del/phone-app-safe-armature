import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BranchPanel } from '@/components/BranchInfo';
import { Backdrop, BrandHeader, listFooter } from '@/components/brand';
import { ItemLines, MoneyLines } from '@/components/RecordCard';
import { Button, ErrorText, Field, ListState, RebarDot, Segments, colors } from '@/components/ui';
import { backend } from '@/lib/backend';
import {
  errorText, formatMeters, formatMoney, formatPieces, formatQuantity, newRequestKey, parseQuantity, priceOf, totalMeters, totalPieces, unitLabel, wholePieces, type Unit,
} from '@/lib/format';
import { canUseBranch, useProfile } from '@/lib/session';
import type { Item } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

type Mode = 'sell' | 'order' | 'edit';
type Entry = { text: string; unit: Unit };
/** Бүх горимд метрээр эхэлнэ. */
const EMPTY: Entry = { text: '', unit: 'meter' };

const copy: Record<Mode, { tab: string; column: string; submit: string }> = {
  sell: { tab: 'Зарсан', column: 'Зарсан хэмжээ', submit: 'Зарсан гэж бүртгэх' },
  order: { tab: 'Захиалах', column: 'Захиалах хэмжээ', submit: 'Менежерт илгээх' },
  edit: { tab: 'Үлдэгдэл засах', column: 'Шинэ үлдэгдэл', submit: 'Үлдэгдэл хадгалах' },
};

export default function BranchScreen() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const branchId = Number(params.id);
  const profile = useProfile();
  const canUse = canUseBranch(profile, branchId);
  const { data, error, refreshing, refresh, reload } = useLoad(useCallback(() => backend.getBranch(branchId), [branchId]));
  const [mode, setMode] = useState<Mode>('sell');
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  /** Баталгаажуулах цонх нээгдэх үеийн хуулбар; арын шинэчлэлт үүнийг өөрчлөхгүй. */
  const [draft, setDraft] = useState<Item[] | null>(null);
  /** Хэмжээ өөрчлөгдөх хүртэл хэвээр: сүлжээ тасарсны дараа дахин илгээхэд давхар бүртгэхгүй. */
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const entryOf = (id: number) => entries[id] ?? EMPTY;
  const setEntry = (id: number, change: Partial<Entry>) => {
    setEntries((all) => ({ ...all, [id]: { ...(all[id] ?? EMPTY), ...change } }));
    setRequestKey(newRequestKey());
  };
  const parse = (i: Item) => parseQuantity(entryOf(i.productId).text, entryOf(i.productId).unit, i.length);

  const problem = (i: Item): string | null => {
    const { text, unit } = entryOf(i.productId);
    if (!text.trim()) return null;
    const meters = parse(i);
    if (meters === null || (mode !== 'edit' && meters <= 0)) {
      return unit === 'piece' ? 'Боодлыг бүхэл тоогоор бичнэ' : 'Метрийг зөв бичнэ үү (5.5)';
    }
    return mode === 'sell' && meters > i.quantity ? 'Үлдэгдлээс их байна' : null;
  };
  const entered = (data?.stock ?? []).filter((i) => entryOf(i.productId).text.trim());
  const invalid = entered.some(problem);
  const items: Item[] = invalid ? [] : entered.map((i) => ({ ...i, quantity: parse(i)! }));

  /** Ачаа зөвхөн бүтэн боодлоор ирдэг тул захиалгын хэмжээг дээш нь бүхэлтгэнэ. */
  const roundUp = (list: Item[]) => {
    for (const i of list) setEntry(i.productId, { text: String(wholePieces(i.quantity, i.length)), unit: 'meter' });
  };

  const changeMode = (next: Mode) => { setMode(next); setEntries({}); setActionError(''); setRequestKey(newRequestKey()); };

  async function saveStock() {
    setBusy(true);
    setActionError('');
    try {
      for (const i of items) await backend.setStock(branchId, i.productId, i.quantity);
      setEntries({});
    } catch (e) { setActionError(errorText(e)); }
    await reload();
    setBusy(false);
  }

  const modes: Mode[] = profile.role === 'admin' ? ['sell', 'order', 'edit'] : ['sell', 'order'];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop />
      <BrandHeader title={data?.name ?? params.name ?? ''} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <FlatList
        data={data?.stock} keyExtractor={(i) => String(i.productId)} contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled" refreshing={refreshing} onRefresh={() => void refresh()} extraData={[entries, mode]} {...listFooter}
        ListHeaderComponent={data ? (
          <View style={{ gap: 12, paddingBottom: 4 }}>
            <BranchPanel branch={data} canEdit={profile.role === 'admin'} canUse={canUse} onSaved={reload} />
            {!data.stock.length ? null : canUse ? (
              <>
                <Segments value={mode} onChange={changeMode} options={modes.map((value) => ({ value, label: copy[value].tab }))} />
                <View style={s.between}>
                  <Text style={s.meta}>Үлдэгдэл</Text>
                  <Text style={s.meta}>{copy[mode].column}</Text>
                </View>
              </>
            ) : <Text style={s.meta}>Өөр салбарын үлдэгдлийг зөвхөн харна.</Text>}
            <ErrorText>{error}</ErrorText>
          </View>
        ) : undefined}
        ListEmptyComponent={<ListState loading={!data} error={error} empty="Энэ салбарт арматур бүртгээгүй байна." onRetry={() => void reload()} />}
        renderItem={({ item }) => {
          const entry = entryOf(item.productId);
          const issue = problem(item);
          const meters = entry.text.trim() ? parse(item) : null;
          return (
            <View style={s.card}>
              <View style={s.row}>
                <RebarDot diameter={item.diameter} />
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>Ø{item.diameter} мм</Text>
                  <Text style={s.price}>{formatMoney(item.price)}/м</Text>
                  <Text style={s.meta}>1 боодол = {formatMeters(item.length)}</Text>
                  {item.quantity === 0 ? <Text style={[s.stock, { color: colors.danger }]}>Дууссан</Text> : (
                    <>
                      <Text style={s.stock}>{formatMeters(item.quantity)}</Text>
                      {item.quantity >= item.length && <Text style={s.meta}>{formatPieces(item.quantity, item.length)}</Text>}
                    </>
                  )}
                  {!!meters && (
                    <Text style={s.entered}>
                      {copy[mode].tab}: {formatQuantity(meters, item.length)}
                      {mode === 'sell' ? `, ${formatMoney(priceOf([{ ...item, quantity: meters }], false).amount)}` : ''}
                    </Text>
                  )}
                  {issue && <Text style={s.issue}>{issue}</Text>}
                </View>
                {canUse && (
                  <View style={{ gap: 6 }}>
                    <TextInput
                      accessibilityLabel={`Ø${item.diameter} ${copy[mode].column}`} style={[s.input, issue && { borderColor: colors.danger }]}
                      keyboardType={entry.unit === 'piece' ? 'number-pad' : 'decimal-pad'} maxLength={9} selectTextOnFocus
                      placeholder="0" placeholderTextColor={colors.placeholder}
                      value={entry.text} onChangeText={(text) => setEntry(item.productId, { text })}
                    />
                    <View style={s.units}>
                      {(['piece', 'meter'] as const).map((unit) => (
                        <Pressable key={unit} accessibilityRole="button" accessibilityLabel={`Ø${item.diameter} ${unit === 'piece' ? 'боодлоор' : 'метрээр'}`}
                          accessibilityState={{ selected: entry.unit === unit }} hitSlop={6}
                          style={[s.unit, entry.unit === unit && { backgroundColor: colors.primary }]}
                          onPress={() => setEntry(item.productId, { unit })}>
                          <Text style={[s.unitText, entry.unit === unit && { color: colors.onPrimary }]}>{unitLabel[unit]}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
              {mode === 'order' && !issue && !!meters && <PieceHint items={[{ ...item, quantity: meters }]} onRound={roundUp} />}
            </View>
          );
        }}
      />
      {entered.length > 0 && (
        <SafeAreaView edges={['bottom']} style={s.footer}>
          <View style={s.footerIn}>
            <ErrorText>{actionError}</ErrorText>
            {!invalid && <Text style={s.meta}>Нийт {formatMeters(totalMeters(items))} ({totalPieces(items)} бүтэн боодол)</Text>}
            {!invalid && mode === 'sell' && <Text style={s.name}>{formatMoney(priceOf(items, false).amount)} <Text style={s.meta}>НӨАТ-гүй</Text></Text>}
            <Button title={mode === 'edit' ? copy.edit.submit : 'Үргэлжлүүлэх'} busy={busy} disabled={invalid}
              onPress={() => (mode === 'edit' ? void saveStock() : setDraft(items))} />
          </View>
        </SafeAreaView>
      )}
      <Modal visible={!!draft} animationType="slide" onRequestClose={() => setDraft(null)}>
        {draft && mode !== 'edit' && (
          <ConfirmForm mode={mode} branchId={branchId} requestKey={requestKey} items={draft}
            onRound={(list) => { roundUp(list); setDraft(draft.map((i) => ({ ...i, quantity: wholePieces(i.quantity, i.length) }))); }}
            onClose={() => { setDraft(null); void reload(); }}
            onDone={() => { setDraft(null); setEntries({}); router.dismissTo(mode === 'sell' ? '/sales' : '/orders'); }} />
        )}
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** Бүтэн боодол биш захиалгад сануулж, нэг товчоор бүхэлтгэнэ. */
function PieceHint({ items, onRound }: { items: Item[]; onRound: (items: Item[]) => void }) {
  const partial = items.filter((i) => wholePieces(i.quantity, i.length) !== i.quantity);
  if (!partial.length) return null;
  return (
    <View accessibilityRole="alert" style={s.hint}>
      {partial.map((i) => (
        <Text key={i.productId} style={s.hintText}>
          Ø{i.diameter} мм 1 боодолдоо заавал {formatMeters(i.length)} байдаг. Захиалгаа {formatQuantity(wholePieces(i.quantity, i.length), i.length)} болгох уу?
        </Text>
      ))}
      <Pressable accessibilityRole="button" style={s.hintButton} onPress={() => onRound(partial)}>
        <Text style={s.hintButtonText}>{partial.length === 1 ? `Тийм, ${formatMeters(wholePieces(partial[0].quantity, partial[0].length))} болгох` : 'Тийм, бүтэн боодол болгох'}</Text>
      </Pressable>
    </View>
  );
}

function ConfirmForm({ mode, branchId, requestKey, items, onRound, onClose, onDone }: {
  mode: 'sell' | 'order'; branchId: number; requestKey: string; items: Item[]; onRound: (items: Item[]) => void; onClose: () => void; onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [vat, setVat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    const record = {
      requestKey, branchId, note: note.trim(), items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    };
    try {
      await (mode === 'sell' ? backend.recordSale({ ...record, vat }) : backend.createOrder(record));
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled">
          <Text style={s.formTitle}>{mode === 'sell' ? 'Борлуулалт бүртгэх' : 'Нэмэлт арматур захиалах'}</Text>
          <View style={s.summary}><ItemLines items={items} money={mode === 'sell'} /></View>
          {mode === 'order' && !busy && <PieceHint items={items} onRound={onRound} />}
          {mode === 'sell' && (
            <>
              <Segments value={vat ? 'yes' : 'no'} onChange={(v) => setVat(v === 'yes')}
                options={[{ value: 'no', label: 'НӨАТ-гүй' }, { value: 'yes', label: 'НӨАТ-тэй (+10%)' }]} />
              <View style={s.summary}><MoneyLines vat={vat} {...priceOf(items, vat)} /></View>
            </>
          )}
          <Field label="Тайлбар (заавал биш)" value={note} onChangeText={setNote} maxLength={500} multiline style={{ minHeight: 88, paddingTop: 12 }} />
          <Text style={s.meta}>
            {mode === 'sell' ? 'Бүртгэмэгц салбарын үлдэгдлээс хасагдана.' : 'Менежер баталж, ачаа ирсний дараа үлдэгдэлд нэмэгдэнэ.'}
          </Text>
          <ErrorText>{error}</ErrorText>
          <Button title={copy[mode].submit} busy={busy} onPress={() => void submit()} />
          <Button kind="outline" title="Буцах" disabled={busy} onPress={onClose} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 8, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { gap: 4, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  price: { fontSize: 15, fontWeight: '600', color: colors.primary, fontVariant: ['tabular-nums'] },
  stock: { fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  entered: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.ok, fontVariant: ['tabular-nums'] },
  issue: { fontSize: 13, color: colors.danger },
  hint: { gap: 8, marginTop: 6, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.wait, backgroundColor: 'rgba(255,199,111,0.12)' },
  hintText: { fontSize: 14, lineHeight: 20, color: colors.wait },
  hintButton: { minHeight: 44, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.wait },
  hintButtonText: { fontSize: 14, fontWeight: '700', color: colors.onPrimary, textAlign: 'center' },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  input: { width: 132, minHeight: 46, borderWidth: 1, borderColor: colors.fieldLine, backgroundColor: colors.field, borderRadius: 12, paddingHorizontal: 12, fontSize: 17, textAlign: 'right', color: colors.ink },
  units: { flexDirection: 'row', width: 132, borderRadius: 8, backgroundColor: colors.field, overflow: 'hidden' },
  unit: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  unitText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  footer: { backgroundColor: colors.solid, borderTopWidth: 1, borderColor: colors.line },
  footerIn: { padding: 16, gap: 8, width: '100%', maxWidth: 640, alignSelf: 'center' },
  form: { padding: 20, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  formTitle: { fontSize: 26, fontWeight: '800', color: colors.ink },
  summary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 10 },
});
