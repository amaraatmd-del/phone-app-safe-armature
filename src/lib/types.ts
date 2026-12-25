export type Role = 'new' | 'seller' | 'admin';
export type SaleStatus = 'done' | 'voided';
export type OrderStatus = 'pending' | 'approved' | 'received' | 'rejected' | 'cancelled';
export type Provider = 'google' | 'facebook';

export type Profile = { id: string; fullName: string; phone: string; role: Role; branchId: number | null };
export type Product = { productId: number; diameter: number; /** Нэг боодлын урт, м */ length: number };
/** `quantity` үргэлж МЕТРЭЭР. */
export type Item = Product & { quantity: number };
export type BranchInfo = { id: number; name: string; address: string; phone: string; /** Цагийн хуваарь */ hours: string };
export type Branch = BranchInfo & { /** Борлуулагчдын нэр */ sellers: string[]; stock: Item[] };

type RecordBase = {
  id: number; branchName: string; userId: string | null; userName: string; note: string; createdAt: string; items: Item[];
};
export type Sale = RecordBase & { status: SaleStatus };
export type Order = RecordBase & { status: OrderStatus; adminNote: string };

export type NewRecord = {
  /** Нэг маягтад нэг түлхүүр: дахин илгээхэд давхар бүртгэхгүй. */
  requestKey: string;
  branchId: number;
  items: { productId: number; quantity: number }[];
  note: string;
};

export interface Backend {
  onUserChange(cb: (userId: string | null) => void): () => void;
  signInWithProvider(provider: Provider): Promise<void>;
  sendCode(phone: string): Promise<void>;
  verifyCode(phone: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  getProfile(userId: string): Promise<Profile>;
  listBranches(): Promise<Branch[]>;
  getBranch(id: number): Promise<Branch>;
  setBranch(info: BranchInfo): Promise<void>;
  setStock(branchId: number, productId: number, quantity: number): Promise<void>;
  recordSale(sale: NewRecord): Promise<void>;
  /** Борлуулагчид өөрийн салбарынх, менежерт бүх салбарынх ирнэ. */
  listSales(): Promise<Sale[]>;
  voidSale(id: number): Promise<void>;
  createOrder(order: NewRecord): Promise<void>;
  listOrders(active: boolean): Promise<Order[]>;
  decideOrder(id: number, approve: boolean, adminNote: string): Promise<void>;
  receiveOrder(id: number): Promise<void>;
  cancelOrder(id: number): Promise<void>;
  listStaff(): Promise<Profile[]>;
  setStaff(staff: Pick<Profile, 'id' | 'fullName' | 'role' | 'branchId'>): Promise<void>;
}

/** Хэрэглэгчид шууд харуулж болох мессежтэй алдаа. */
export class AppError extends Error {}
