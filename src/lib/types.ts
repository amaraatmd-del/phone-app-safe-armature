export type Role = 'new' | 'seller' | 'admin';
export type SaleStatus = 'done' | 'voided';
export type OrderStatus = 'pending' | 'approved' | 'received' | 'rejected' | 'cancelled';

export type Profile = { id: string; fullName: string; email: string; phone: string; role: Role; branchId: number | null; createdAt: string };
/** Зөвхөн өөрт нь болон менежерт харагдах мэдээлэл. */
export type StaffDetails = {
  birthDate: string | null; gender: '' | 'male' | 'female'; address: string;
  marital: '' | 'single' | 'married' | 'divorced' | 'widowed'; /** Ам бүлийн тоо */ familySize: number | null; /** Яаралтай үед холбогдох хүн */ emergency: string;
};
export type NewAccount = { fullName: string; email: string; phone: string; password: string; /** data:image/jpeg;base64 */ photo: string | null };
export type Product = { productId: number; diameter: number; /** Нэг боодлын урт, м */ length: number; /** 1 метрийн үнэ, ₮, НӨАТ-гүй. Борлуулалтад зарсан үеийн үнэ */ price: number };
/** `quantity` үргэлж МЕТРЭЭР. */
export type Item = Product & { quantity: number };
export type BranchInfo = { id: number; name: string; address: string; phone: string; /** Цагийн хуваарь */ hours: string };
export type Branch = BranchInfo & { /** Борлуулагчдын нэр */ sellers: string[]; /** Зураг сольсон огноо; зураггүй бол null */ photoAt: string | null; stock: Item[] };

type RecordBase = {
  id: number; branchName: string; userId: string | null; userName: string; note: string; createdAt: string; items: Item[];
};
export type Sale = RecordBase & { status: SaleStatus; vat: boolean; /** НӨАТ-гүй дүн, ₮ */ amount: number; vatAmount: number };
export type Period = 'day' | 'week' | 'month' | 'year' | 'all';
/** `bucket`: өдөр, жилийн болон бүх хугацааны тайланд сарын эхний өдөр (YYYY-MM-DD). `seller`: борлуулагчийн түлхүүр. */
export type ReportRow = {
  bucket: string; seller: string; sellerName: string; branchId: number; branchName: string; count: number; amount: number; vatAmount: number;
};
export type ReportItem = { bucket: string; seller: string; branchId: number; productId: number; diameter: number; length: number; quantity: number };
export type Report = { rows: ReportRow[]; items: ReportItem[] };
/** Тайлангийн нэг өдөр (эсвэл сар)-ийн борлуулалтууд. `seller`: ReportRow.seller */
export type SaleFilter = { bucket: string; byMonth: boolean; seller?: string; branchId?: number };
export type Order = RecordBase & { status: OrderStatus; adminNote: string };

export type NewRecord = {
  /** Нэг маягтад нэг түлхүүр: дахин илгээхэд давхар бүртгэхгүй. */
  requestKey: string;
  branchId: number;
  items: { productId: number; quantity: number }[];
  note: string;
};

export type MediaType = 'image' | 'video';
/** Утаснаас сонгосон, хараахан илгээгээгүй файл. */
export type LocalMedia = { type: MediaType; uri: string; mime: string; ext: string };
/** Нэг борлуулагч менежертэй ярих яриа. */
export type Chat = {
  sellerId: string; sellerName: string; branchName: string; lastBody: string; lastType: MediaType | null; lastAt: string | null; unread: number;
};
export type Message = {
  id: number; senderId: string | null; senderName: string; body: string; mediaPath: string | null; mediaType: MediaType | null; createdAt: string;
};

export const SALES_LIMIT = 200;

export interface Backend {
  onUserChange(cb: (userId: string | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(account: NewAccount): Promise<void>;
  signOut(): Promise<void>;
  getProfile(userId: string): Promise<Profile>;
  getPhoto(userId: string): Promise<string | null>;
  setPhoto(image: string): Promise<void>;
  listBranches(): Promise<Branch[]>;
  getBranch(id: number): Promise<Branch>;
  setBranch(info: BranchInfo): Promise<void>;
  getBranchPhoto(id: number): Promise<string | null>;
  setBranchPhoto(id: number, image: string): Promise<void>;
  setStock(branchId: number, productId: number, quantity: number): Promise<void>;
  recordSale(sale: NewRecord & { vat: boolean }): Promise<void>;
  /** Менежерт бүх борлуулагч, бусдад зөвхөн өөрийнх нь. */
  salesReport(period: Period): Promise<Report>;
  /** Салбарын нийт дүн: менежерт бүх салбар; борлуулагчид өөрийн салбар, борлуулагчийн нэргүйгээр. */
  branchReport(period: Period): Promise<Report>;
  /** Борлуулагчид өөрийн салбарынх, менежерт бүх салбарынх ирнэ. */
  listSales(): Promise<Sale[]>;
  /** Буцаагаагүй борлуулалт, шинэ нь эхэндээ, ихдээ SALES_LIMIT. */
  listSalesIn(filter: SaleFilter): Promise<Sale[]>;
  voidSale(id: number): Promise<void>;
  createOrder(order: NewRecord): Promise<void>;
  listOrders(active: boolean): Promise<Order[]>;
  decideOrder(id: number, approve: boolean, adminNote: string): Promise<void>;
  receiveOrder(id: number): Promise<void>;
  cancelOrder(id: number): Promise<void>;
  listStaff(): Promise<Profile[]>;
  setStaff(staff: Pick<Profile, 'id' | 'fullName' | 'role' | 'branchId'>): Promise<void>;
  getDetails(userId: string): Promise<StaffDetails | null>;
  setDetails(userId: string, details: StaffDetails): Promise<void>;
  /** Менежер ажилтанд шинэ нууц үг өгнө. Хуучныг нь хэн ч харж чадахгүй. */
  resetPassword(userId: string, password: string): Promise<void>;
  /** Менежерт бүх борлуулагч, борлуулагчид зөвхөн өөрийнх нь яриа. */
  listChats(): Promise<Chat[]>;
  /** Сүүлийн `limit` мессеж, хуучнаас шинэ рүү. */
  listMessages(sellerId: string, limit: number): Promise<Message[]>;
  /** `requestKey`: дахин илгээхэд давхардахгүй. */
  sendMessage(message: { requestKey: string; sellerId: string; body: string; media: LocalMedia | null }): Promise<void>;
  markRead(sellerId: string, lastId: number): Promise<void>;
  /** Хаалттай файлын түр холбоос. */
  mediaUrl(path: string): Promise<string>;
  /** Бүртгэлийг бүрмөсөн устгана; борлуулалтын түүх үлдэнэ. */
  deleteStaff(id: string): Promise<void>;
}

/** Хэрэглэгчид шууд харуулж болох мессежтэй алдаа. */
export class AppError extends Error {}
