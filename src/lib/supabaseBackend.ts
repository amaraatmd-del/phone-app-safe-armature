import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { readFile } from './readFile';
import {
  AppError, SALES_LIMIT, type Backend, type Branch, type BranchInfo, type Chat, type Item, type MediaType, type Message, type NewRecord, type Order, type OrderStatus, type Profile, type Report, type Role,
  type Sale, type SaleStatus, type StaffDetails,
} from './types';

type ItemRow = { quantity: number; unit_price?: number; products: { id: number; diameter_mm: number; length_m: number; price_per_m: number } };
type RecordRow = {
  id: number; user_id: string | null; user_name: string; note: string; created_at: string; branches: { name: string };
};
type SaleRow = RecordRow & { status: SaleStatus; vat: boolean; amount: number; vat_amount: number; sale_items: ItemRow[] };
type OrderRow = RecordRow & { status: OrderStatus; admin_note: string; order_items: ItemRow[] };
type BranchRow = BranchInfo & { photo_at: string | null; stock: ItemRow[] };
type ChatRow = {
  seller_id: string; seller_name: string; branch_name: string; last_body: string; last_type: MediaType | null; last_at: string | null; unread: number;
};
type MessageRow = {
  id: number; sender_id: string | null; sender_name: string; body: string; media_path: string | null; media_type: MediaType | null; created_at: string;
};
type SellerRow = { branch_id: number; seller_name: string };
type ProfileRow = { id: string; full_name: string; phone: string; role: Role; branch_id: number | null; email: string; created_at: string };

const PRODUCT = 'products(id, diameter_mm, length_m, price_per_m)';
const ITEM = `(quantity, ${PRODUCT})`;
const RECORD = 'id, status, user_id, user_name, note, created_at, branches(name)';
const BRANCH = `id, name, address, phone, hours, photo_at, stock${ITEM}`;
const PROFILE = 'id, full_name, email, phone, role, branch_id, created_at';

const toItems = (rows: ItemRow[]): Item[] =>
  rows
    .map((r) => ({
      productId: r.products.id, diameter: r.products.diameter_mm,
      length: Number(r.products.length_m), price: Number(r.unit_price ?? r.products.price_per_m), quantity: Number(r.quantity),
    }))
    .sort((x, y) => x.diameter - y.diameter);
const toRecord = (r: RecordRow) => ({
  id: r.id, branchName: r.branches.name, userId: r.user_id, userName: r.user_name, note: r.note, createdAt: r.created_at,
});
const toBranch = ({ stock, photo_at, ...b }: BranchRow, sellers: SellerRow[]): Branch => ({
  ...b, photoAt: photo_at, stock: toItems(stock), sellers: sellers.filter((x) => x.branch_id === b.id).map((x) => x.seller_name),
});
const toProfile = (p: ProfileRow): Profile => ({
  id: p.id, fullName: p.full_name, phone: p.phone, role: p.role, branchId: p.branch_id, email: p.email, createdAt: p.created_at,
});
const toSales = (result: Parameters<typeof check>[0]) => (check(result) as unknown as SaleRow[]).map((r): Sale => ({
  ...toRecord(r), status: r.status, vat: r.vat, amount: Number(r.amount), vatAmount: Number(r.vat_amount), items: toItems(r.sale_items),
}));
const recordParams = (r: NewRecord) => ({
  p_request_key: r.requestKey, p_branch_id: r.branchId, p_note: r.note,
  p_items: r.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
});

/** P0001 нь манай SQL функцийн `raise exception` тул мессежийг нь шууд харуулна. */
function check<T>({ data, error }: { data: T; error: { code?: string; message: string } | null }) {
  if (!error) return data as NonNullable<T>;
  console.warn(error.message);
  throw error.code === 'P0001' ? new AppError(error.message) : new Error(error.message);
}

const signInErrors: Record<string, string> = {
  invalid_credentials: 'Имэйл эсвэл нууц үг буруу байна.',
  over_request_rate_limit: 'Хэт олон удаа оролдлоо. Түр хүлээгээд дахин оролдоно уу.',
};
const signUpErrors: Record<string, string> = {
  user_already_exists: 'Энэ имэйл хаяг бүртгэлтэй байна.',
  email_exists: 'Энэ имэйл хаяг бүртгэлтэй байна.',
  email_address_invalid: 'Имэйл хаяг буруу байна.',
  weak_password: 'Нууц үг хэт амархан байна. Өөр нууц үг сонгоно уу.',
  over_request_rate_limit: 'Хэт олон удаа оролдлоо. Түр хүлээнэ үү.',
};

export function createSupabaseBackend(url: string, key: string): Backend {
  const isWeb = Platform.OS === 'web';
  const supabase = createClient(url, key, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: isWeb, flowType: 'pkce' },
  });
  if (!isWeb) {
    AppState.addEventListener('change', (s) =>
      s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
    );
  }

  const chatFiles = supabase.storage.from('chat');
  const URL_SECONDS = 3600;
  /** Мессежийн жагсаалт байнга шинэчлэгдэхэд холбоос солигдож зураг дахин татагдахаас сэргийлнэ. */
  const urls = new Map<string, { url: string; until: number }>();
  const selectSales = () => supabase.from('sales').select(`${RECORD}, vat, amount, vat_amount, sale_items(quantity, unit_price, ${PRODUCT})`);
  const listSellers = async () => check(await supabase.rpc('branch_sellers')) as SellerRow[];

  return {
    onUserChange(cb) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) return;
      const message = signInErrors[error.code ?? ''];
      throw message ? new AppError(message) : new Error(error.message);
    },
    async signUp({ fullName, email, phone, password, photo }) {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } });
      if (error) {
        console.warn(error.message);
        throw new AppError(signUpErrors[error.code ?? ''] ?? 'Бүртгэл үүсгэж чадсангүй. Дахин оролдоно уу.');
      }
      if (!data.session) throw new AppError('Имэйлээр ирсэн холбоосоор бүртгэлээ баталгаажуулна уу.');
      // Бүртгэл аль хэдийн үүссэн тул зураг амжилтгүй болбол зогсоохгүй; «Бүртгэл» цэснээс дахин оруулж болно.
      if (photo) await this.setPhoto(photo).catch((e) => console.warn(e));
    },
    async signOut() {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw new Error(error.message);
    },
    async getProfile(userId) {
      return toProfile(check(await supabase.from('profiles').select(PROFILE).eq('id', userId).single()) as ProfileRow);
    },
    async getPhoto(userId) {
      const { data, error } = await supabase.from('profile_photos').select('image').eq('user_id', userId).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.image as string | undefined) ?? null;
    },
    async setPhoto(image) {
      check(await supabase.rpc('set_photo', { p_image: image }));
    },
    async listBranches() {
      const [rows, sellers] = await Promise.all([supabase.from('branches').select(BRANCH).order('id'), listSellers()]);
      return (check(rows) as unknown as BranchRow[]).map((b) => toBranch(b, sellers));
    },
    async getBranch(id) {
      const [row, sellers] = await Promise.all([supabase.from('branches').select(BRANCH).eq('id', id).single(), listSellers()]);
      return toBranch(check(row) as unknown as BranchRow, sellers);
    },
    async setBranch(b) {
      check(await supabase.rpc('set_branch', {
        p_branch_id: b.id, p_name: b.name, p_address: b.address, p_phone: b.phone, p_hours: b.hours,
      }));
    },
    async getBranchPhoto(id) {
      const { data, error } = await supabase.from('branch_photos').select('image').eq('branch_id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.image as string | undefined) ?? null;
    },
    async setBranchPhoto(id, image) {
      check(await supabase.rpc('set_branch_photo', { p_branch_id: id, p_image: image }));
    },
    async setStock(branchId, productId, quantity) {
      check(await supabase.rpc('set_stock', { p_branch_id: branchId, p_product_id: productId, p_quantity: quantity }));
    },
    async recordSale(sale) {
      check(await supabase.rpc('record_sale', { ...recordParams(sale), p_vat: sale.vat }));
    },
    async listSales() {
      return toSales(await selectSales().order('created_at', { ascending: false }).limit(SALES_LIMIT));
    },
    async listSalesIn({ bucket, byMonth, seller, branchId }) {
      const [year, month, day] = bucket.split('-').map(Number);
      // Тайлан өдрийг Улаанбаатарын цагаар (UTC+8) тооцдог.
      const at = (m: number, d: number) => new Date(Date.UTC(year, m - 1, d, -8)).toISOString();
      let query = selectSales().eq('status', 'done').gte('created_at', at(month, day)).lt('created_at', byMonth ? at(month + 1, 1) : at(month, day + 1));
      if (branchId) query = query.eq('branch_id', branchId);
      if (seller?.startsWith('x:')) query = query.is('user_id', null).eq('user_name', seller.slice(2));
      else if (seller) query = query.eq('user_id', seller);
      return toSales(await query.order('created_at', { ascending: false }).limit(SALES_LIMIT));
    },
    async salesReport(period) {
      return check(await supabase.rpc('sales_report', { p_period: period })) as Report;
    },
    async branchReport(period) {
      return check(await supabase.rpc('branch_report', { p_period: period })) as Report;
    },
    async voidSale(id) {
      check(await supabase.rpc('void_sale', { p_sale_id: id }));
    },
    async createOrder(order) {
      check(await supabase.rpc('create_order', recordParams(order)));
    },
    async listOrders(active) {
      const statuses: OrderStatus[] = active ? ['pending', 'approved'] : ['received', 'rejected', 'cancelled'];
      const rows = check(
        await supabase.from('orders').select(`${RECORD}, admin_note, order_items${ITEM}`).in('status', statuses)
          .order('created_at', { ascending: false }).limit(200),
      ) as unknown as OrderRow[];
      return rows.map((r): Order => ({
        ...toRecord(r), status: r.status, adminNote: r.admin_note, items: toItems(r.order_items),
      }));
    },
    async decideOrder(id, approve, adminNote) {
      check(await supabase.rpc('decide_order', { p_order_id: id, p_approve: approve, p_admin_note: adminNote }));
    },
    async receiveOrder(id) {
      check(await supabase.rpc('receive_order', { p_order_id: id }));
    },
    async cancelOrder(id) {
      check(await supabase.rpc('cancel_order', { p_order_id: id }));
    },
    async listStaff() {
      const rows = check(await supabase.from('profiles').select(PROFILE).order('created_at', { ascending: false }));
      return (rows as ProfileRow[]).map(toProfile);
    },
    async setStaff(s) {
      check(await supabase.rpc('set_staff', {
        p_user_id: s.id, p_full_name: s.fullName, p_role: s.role, p_branch_id: s.branchId,
      }));
    },
    async listChats() {
      return (check(await supabase.rpc('chat_threads')) as ChatRow[]).map((c): Chat => ({
        sellerId: c.seller_id, sellerName: c.seller_name, branchName: c.branch_name,
        lastBody: c.last_body, lastType: c.last_type, lastAt: c.last_at, unread: Number(c.unread),
      }));
    },
    async listMessages(sellerId, limit) {
      const rows = check(await supabase.from('chat_messages').select('id, sender_id, sender_name, body, media_path, media_type, created_at')
        .eq('seller_id', sellerId).order('id', { ascending: false }).limit(limit)) as MessageRow[];
      return rows.reverse().map((m): Message => ({
        id: m.id, senderId: m.sender_id, senderName: m.sender_name, body: m.body, mediaPath: m.media_path, mediaType: m.media_type, createdAt: m.created_at,
      }));
    },
    async sendMessage({ requestKey, sellerId, body, media }) {
      const path = media && `${sellerId}/${requestKey}.${media.ext}`;
      if (media && path) {
        const { error } = await chatFiles.upload(path, await readFile(media.uri), { contentType: media.mime });
        const code = String((error as { statusCode?: string } | null)?.statusCode ?? '');
        // 409: өмнөх оролдлогод файл нь хүрсэн, мессеж нь үлдсэн.
        if (error && code !== '409') {
          console.warn(error.message);
          throw code === '413' ? new AppError('Файл 50 MB-аас их байна.') : new Error(error.message);
        }
      }
      check(await supabase.rpc('send_message', {
        p_request_key: requestKey, p_seller_id: sellerId, p_body: body, p_media_path: path, p_media_type: media?.type ?? null,
      }));
    },
    async markRead(sellerId, lastId) {
      check(await supabase.rpc('mark_read', { p_seller_id: sellerId, p_last_id: lastId }));
    },
    async mediaUrl(path) {
      const known = urls.get(path);
      if (known && known.until > Date.now()) return known.url;
      const { data, error } = await chatFiles.createSignedUrl(path, URL_SECONDS);
      if (error) throw new Error(error.message);
      urls.set(path, { url: data.signedUrl, until: Date.now() + (URL_SECONDS - 600) * 1000 });
      return data.signedUrl;
    },
    async getDetails(userId) {
      const { data, error } = await supabase.from('staff_details')
        .select('birthDate:birth_date, gender, address, marital, familySize:family_size, emergency').eq('user_id', userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data as StaffDetails | null;
    },
    async setDetails(userId, d) {
      check(await supabase.rpc('set_staff_details', {
        p_user_id: userId, p_birth_date: d.birthDate, p_gender: d.gender, p_address: d.address,
        p_marital: d.marital, p_family_size: d.familySize, p_emergency: d.emergency,
      }));
    },
    async resetPassword(userId, password) {
      check(await supabase.rpc('reset_password', { p_user_id: userId, p_password: password }));
    },
    async deleteStaff(id) {
      check(await supabase.rpc('delete_staff', { p_user_id: id }));
      // Чатын файлуудыг цэвэрлэнэ. Бүртгэл аль хэдийн устсан тул амжилтгүй болбол зогсоохгүй.
      const { data: files, error } = await chatFiles.list(id, { limit: 1000 });
      const removed = files?.length ? await chatFiles.remove(files.map((f) => `${id}/${f.name}`)) : { error };
      if (removed.error) console.warn(removed.error.message);
    },
  };
}
