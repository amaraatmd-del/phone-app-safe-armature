import AsyncStorage from '@react-native-async-storage/async-storage';

import { priceOf, round2, wholePieces } from './format';
import { isMonthly } from './report';
import { AppError, type Backend, type Item, type Message, type NewRecord, type Order, type Period, type Profile, type Report, type Sale, type StaffDetails } from './types';

/**
 * Supabase холбоогүй үед ашиглах туршилтын өгөгдөл. Зөвхөн энэ төхөөрөмж дээр хадгалагдана.
 * Дүрэм нь supabase/migrations доторх SQL функцүүдтэй ижил.
 */
export const DEMO_PASSWORD = '12345678';

const STORAGE_KEY = 'demo-v5';

type Account = Profile & { password: string; photo: string | null };
const account = (id: string, fullName: string, role: Profile['role'], branchId: number | null): Account => ({
  id, fullName, email: `${id}@example.com`, phone: '88001122', role, branchId, createdAt: '2026-12-25T01:00:00.000Z',
  password: DEMO_PASSWORD, photo: null,
});
let profiles: Account[] = [
  account('new', 'Туршилтын Ажилтан', 'new', null),
  account('seller', 'Туршилтын Борлуулагч', 'seller', 1),
  account('admin', 'Туршилтын Менежер', 'admin', null),
];
const publicProfile = ({ password: _password, photo: _photo, ...p }: Account): Profile => p;
let branches = Array.from({ length: 8 }, (_, b) => ({
  id: b + 1, name: `Салбар ${b + 1}`, address: `Жишээ хаяг ${b + 1}`, phone: '', hours: '09:00-18:00', photoAt: null as string | null,
  stock: [[6, 200, 600], [7, 200, 900], [8, 100, 1300], [10, 100, 1800], [12, 50, 2300]].map(([diameter, length, price], i): Item => ({
    productId: i + 1, diameter, length, price, quantity: (((b + 1) * 7 + i * 5 + 3) % (7 + b)) * 5 * length,
  })),
}));
let details: Record<string, StaffDetails> = {};
let branchPhotos: Record<number, string> = {};
let sales: (Sale & { branchId: number; key: string })[] = [];
let orders: (Order & { branchId: number; key: string })[] = [];
let messages: (Message & { sellerId: string; key: string })[] = [];
/** `${хэрэглэгч} ${борлуулагч}` → уншсан сүүлийн мессеж */
let reads: Record<string, number> = {};
/** Туршилтад файл хадгалагдахгүй, апп хаагдахад алга болно. */
const media = new Map<string, string>();
let current: string | null = null;
let listener: ((id: string | null) => void) | null = null;

export function demoSignIn(id: string | null) {
  current = id;
  void save();
  listener?.(id);
}

const save = () => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ profiles, branches, branchPhotos, sales, orders, details, messages, reads, current }));

async function restore() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved) ({ profiles, branches, branchPhotos, sales, orders, details = {}, messages = [], reads = {}, current } = JSON.parse(saved));
  } catch (e) {
    console.warn('Туршилтын өгөгдөл уншигдсангүй', e);
  }
}

/** Туршилтын өгөгдлийг анхны байдалд оруулна. */
export async function demoReset() {
  ({ profiles, branches, branchPhotos, sales, orders, details, messages, reads } = JSON.parse(initial));
  demoSignIn(null);
}
const initial = JSON.stringify({ profiles, branches, branchPhotos, sales, orders, details, messages, reads });
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const me = () => profiles.find((p) => p.id === current)!;
const withSellers = (b: (typeof branches)[number]) =>
  copy({ ...b, sellers: profiles.filter((p) => p.role === 'seller' && p.branchId === b.id).map((p) => p.fullName) });
const canChat = (sellerId: string) => me().role === 'admin' || (me().role === 'seller' && sellerId === current);
const mine = (r: { branchId: number }) => me().role === 'admin' || me().branchId === r.branchId;
const rowOf = (branchId: number, productId: number) =>
  branches[branchId - 1].stock.find((s) => s.productId === productId)!;
const addStock = (branchId: number, items: Item[]) =>
  items.forEach((i) => { const row = rowOf(branchId, i.productId); row.quantity = round2(row.quantity + i.quantity); });
const toRecord = (r: NewRecord, id: number) => ({
  id, key: r.requestKey, branchId: r.branchId, branchName: branches[r.branchId - 1].name, userId: current,
  userName: me().fullName, note: r.note, createdAt: new Date().toISOString(),
  items: r.items.map((i) => ({ ...rowOf(r.branchId, i.productId), quantity: i.quantity })),
});

const sellerKey = (s: Sale) => (profiles.some((p) => p.id === s.userId) ? s.userId! : `x:${s.userName}`);
function bucketOf(iso: string, byMonth: boolean) {
  const at = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${byMonth ? '01' : pad(at.getDate())}`;
}
function reportOf(period: Period, byBranch: boolean): Report {
  const isAdmin = me().role === 'admin';
  const hidden = byBranch && !isAdmin;
  const now = new Date();
  const from = period === 'all' ? new Date(0) : new Date(now.getFullYear(), period === 'year' ? 0 : now.getMonth(),
    period === 'day' ? now.getDate() : period === 'week' ? now.getDate() - 6 : 1);
  const report: Report = { rows: [], items: [] };
  for (const s of sales) {
    const at = new Date(s.createdAt);
    if (s.status !== 'done' || at < from || !(isAdmin || (byBranch ? mine(s) : s.userId === current))) continue;
    const bucket = bucketOf(s.createdAt, isMonthly(period));
    const seller = hidden ? '' : sellerKey(s);
    report.rows.push({
      bucket, seller, sellerName: hidden ? '' : s.userName, branchId: s.branchId, branchName: s.branchName, count: 1, amount: s.amount, vatAmount: s.vatAmount,
    });
    for (const { productId, diameter, length, quantity } of s.items) report.items.push({ bucket, seller, branchId: s.branchId, productId, diameter, length, quantity });
  }
  return report;
}

const memory: Backend = {
  onUserChange(cb) {
    listener = cb;
    void restore().then(() => listener === cb && cb(current));
    return () => { listener = null; };
  },
  async signIn(email, password) {
    const found = profiles.find((p) => p.email === email && p.password === password);
    if (!found) throw new AppError('Имэйл эсвэл нууц үг буруу байна.');
    demoSignIn(found.id);
  },
  async signUp({ fullName, email, phone, password, photo }) {
    if (profiles.some((p) => p.email === email)) throw new AppError('Энэ имэйл хаяг бүртгэлтэй байна.');
    const id = `u${Date.now()}`;
    profiles = [{ ...account(id, fullName, 'new', null), email, phone, password, photo, createdAt: new Date().toISOString() }, ...profiles];
    demoSignIn(id);
  },
  async signOut() { demoSignIn(null); },
  async getProfile(id) { return publicProfile(profiles.find((p) => p.id === id)!); },
  async getPhoto(id) { return profiles.find((p) => p.id === id)?.photo ?? null; },
  async setPhoto(image) { me().photo = image; },
  async listBranches() { return branches.map(withSellers); },
  async getBranch(id) { return withSellers(branches[id - 1]); },
  async setBranch(info) { Object.assign(branches[info.id - 1], info); },
  async getBranchPhoto(id) { return branchPhotos[id] ?? null; },
  async setBranchPhoto(id, image) { branchPhotos[id] = image; branches[id - 1].photoAt = new Date().toISOString(); },
  async setStock(branchId, productId, quantity) { rowOf(branchId, productId).quantity = quantity; },
  async recordSale(r) {
    if (sales.some((s) => s.key === r.requestKey)) return;
    const record = toRecord(r, 1001 + sales.length);
    const sale = { ...record, status: 'done' as const, vat: r.vat, ...priceOf(record.items, r.vat) };
    const short = sale.items.find((i) => rowOf(r.branchId, i.productId).quantity < i.quantity);
    if (short) throw new AppError(`Ø${short.diameter} арматурын үлдэгдэл хүрэлцэхгүй байна`);
    addStock(r.branchId, sale.items.map((i) => ({ ...i, quantity: -i.quantity })));
    sales = [sale, ...sales];
  },
  async listSales() { return copy(sales.filter(mine)); },
  async listSalesIn({ bucket, byMonth, seller, branchId }) {
    return copy(sales.filter((s) => mine(s) && s.status === 'done' && bucketOf(s.createdAt, byMonth) === bucket
      && (!branchId || s.branchId === branchId) && (!seller || sellerKey(s) === seller)));
  },
  async salesReport(period) { return reportOf(period, false); },
  async branchReport(period) { return reportOf(period, true); },
  async voidSale(id) {
    const sale = sales.find((s) => s.id === id && s.status === 'done');
    if (!sale) throw new AppError('Энэ борлуулалтыг буцаах боломжгүй');
    sale.status = 'voided';
    addStock(sale.branchId, sale.items);
  },
  async createOrder(r) {
    if (orders.some((o) => o.key === r.requestKey)) return;
    const record = toRecord(r, 1001 + orders.length);
    const part = record.items.find((i) => wholePieces(i.quantity, i.length) !== i.quantity);
    if (part) throw new AppError(`Ø${part.diameter} арматурыг зөвхөн бүтэн боодлоор захиална: 1 боодол = ${part.length} м`);
    orders = [{ ...record, status: 'pending', adminNote: '' }, ...orders];
  },
  async listOrders(active) {
    return copy(orders.filter((o) => mine(o) && ['pending', 'approved'].includes(o.status) === active));
  },
  async decideOrder(id, approve, adminNote) {
    const order = orders.find((o) => o.id === id && o.status === 'pending');
    if (!order) throw new AppError('Энэ захиалга аль хэдийн шийдэгдсэн байна');
    order.status = approve ? 'approved' : 'rejected';
    order.adminNote = adminNote;
  },
  async receiveOrder(id) {
    const order = orders.find((o) => o.id === id && o.status === 'approved' && mine(o));
    if (!order) throw new AppError('Энэ захиалгыг хүлээн авах боломжгүй');
    order.status = 'received';
    addStock(order.branchId, order.items);
  },
  async cancelOrder(id) {
    const order = orders.find((o) => o.id === id && o.userId === current && o.status === 'pending');
    if (!order) throw new AppError('Энэ захиалгыг цуцлах боломжгүй');
    order.status = 'cancelled';
  },
  async listStaff() { return profiles.map(publicProfile); },
  async setStaff(s) { Object.assign(profiles.find((p) => p.id === s.id)!, s); },
  async listChats() {
    return profiles.filter((p) => p.role === 'seller' && canChat(p.id)).map((p) => {
      const thread = messages.filter((m) => m.sellerId === p.id);
      const last = thread.at(-1);
      return {
        sellerId: p.id, sellerName: p.fullName, branchName: branches.find((b) => b.id === p.branchId)?.name ?? '',
        lastBody: last?.body ?? '', lastType: last?.mediaType ?? null, lastAt: last?.createdAt ?? null,
        unread: thread.filter((m) => m.id > (reads[`${current} ${p.id}`] ?? 0) && (p.id === current ? m.senderId !== p.id : m.senderId === p.id)).length,
      };
    }).sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  },
  async listMessages(sellerId, limit) { return canChat(sellerId) ? copy(messages.filter((m) => m.sellerId === sellerId).slice(-limit)) : []; },
  async sendMessage({ requestKey, sellerId, body, media: file }) {
    if (!canChat(sellerId)) throw new AppError('Энэ чатад бичих эрхгүй байна');
    if (messages.some((m) => m.key === requestKey)) return;
    const path = file && `${sellerId}/${requestKey}.${file.ext}`;
    if (file && path) media.set(path, file.uri);
    messages = [...messages, {
      id: (messages.at(-1)?.id ?? 0) + 1, key: requestKey, sellerId, senderId: current, senderName: me().fullName, body,
      mediaPath: path, mediaType: file?.type ?? null, createdAt: new Date().toISOString(),
    }];
  },
  async markRead(sellerId, lastId) { reads[`${current} ${sellerId}`] = lastId; },
  async mediaUrl(path) {
    const uri = media.get(path);
    if (!uri) throw new AppError('Туршилтын файл хадгалагдаагүй');
    return uri;
  },
  async getDetails(id) { return details[id] ? copy(details[id]) : null; },
  async setDetails(id, d) { details[id] = d; },
  async resetPassword(id, password) { profiles.find((p) => p.id === id)!.password = password; },
  async deleteStaff(id) { profiles = profiles.filter((p) => p.id !== id); delete details[id]; messages = messages.filter((m) => m.sellerId !== id); },
};

/** Өөрчлөлт бүрийн дараа хадгална. */
const saved = <A extends unknown[]>(action: (...args: A) => Promise<void>) => async (...args: A) => {
  await action(...args);
  await save();
};

export const demoBackend: Backend = {
  ...memory,
  setBranch: saved(memory.setBranch),
  setBranchPhoto: saved(memory.setBranchPhoto),
  setStock: saved(memory.setStock),
  recordSale: saved(memory.recordSale),
  voidSale: saved(memory.voidSale),
  createOrder: saved(memory.createOrder),
  decideOrder: saved(memory.decideOrder),
  receiveOrder: saved(memory.receiveOrder),
  cancelOrder: saved(memory.cancelOrder),
  setStaff: saved(memory.setStaff),
  setPhoto: saved(memory.setPhoto),
  sendMessage: saved(memory.sendMessage),
  markRead: saved(memory.markRead),
  setDetails: saved(memory.setDetails),
  resetPassword: saved(memory.resetPassword),
  deleteStaff: saved(memory.deleteStaff),
};
