import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { errorText, formatDate, formatMeters, formatPieces } from '@/lib/format';
import type { Item, Order, Sale } from '@/lib/types';
import { Button, ErrorText, Field, StatusTag, colors } from './ui';

export function ItemLines({ items }: { items: Item[] }) {
  return items.map((i) => (
    <View key={i.productId} style={s.row}>
      <Text style={s.text}>Ø{i.diameter} мм</Text>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={s.qty}>{formatPieces(i.quantity, i.length)}</Text>
        <Text style={s.meta}>{formatMeters(i.quantity)}</Text>
      </View>
    </View>
  ));
}

/** Нэг борлуулалт эсвэл захиалга. */
export function RecordCard({ record, children }: { record: Sale | Order; children?: ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title}>№{record.id}</Text>
        <StatusTag status={record.status} />
      </View>
      <Text style={s.meta}>{record.branchName}, {formatDate(record.createdAt)}</Text>
      <Text style={s.meta}>{record.userName}</Text>
      <View style={s.items}><ItemLines items={record.items} /></View>
      {!!record.note && <Text style={s.meta}>Тайлбар: {record.note}</Text>}
      {'adminNote' in record && !!record.adminNote && <Text style={s.text}>Менежерийн хариу: {record.adminNote}</Text>}
      {children}
    </View>
  );
}

/** Хоёр алхамтай үйлдэл: товч → тайлбар, баталгаажуулалт. */
export function ConfirmAction({ title, hint, confirm, danger, noteLabel, onConfirm, onOpen }: {
  title: string; hint: string; confirm: string; danger?: boolean; noteLabel?: string;
  onConfirm: (note: string) => Promise<void>; onOpen?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (value: boolean) => { setOpen(value); setError(''); onOpen?.(value); };

  async function run() {
    setBusy(true);
    setError('');
    try { await onConfirm(note.trim()); toggle(false); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }
  if (!open) return <Button kind={danger ? 'danger' : 'primary'} title={title} onPress={() => toggle(true)} />;
  return (
    <View style={{ gap: 12 }}>
      <Text style={s.meta}>{hint}</Text>
      {noteLabel && <Field label={noteLabel} value={note} onChangeText={setNote} maxLength={300} />}
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button style={s.flex} kind="outline" title="Болих" disabled={busy} onPress={() => toggle(false)} />
        <Button style={s.flex} kind={danger ? 'danger' : 'primary'} title={confirm} busy={busy} onPress={() => void run()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  text: { fontSize: 16, color: colors.ink },
  qty: { fontSize: 16, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  items: { gap: 8, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  flex: { flex: 1, paddingHorizontal: 8 },
});
