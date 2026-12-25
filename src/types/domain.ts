export type BookType = 'NEXO' | 'SOLO DISTRIBUCION';

export type UserRole = 'admin' | 'operador';

export type SaleChannel = 'LIBRERIA' | 'STORE';

export type OrderStatus =
  | 'BORRADOR'
  | 'CONFIRMADO'
  | 'DESPACHADO'
  | 'LIQUIDADO'
  | 'CANCELADO';

export type MovementType =
  | 'INGRESO'
  | 'CONSIGNACION'
  | 'DEVOLUCION'
  | 'VENTA_LIBRERIA'
  | 'VENTA_STORE'
  | 'AJUSTE';

export interface SplitRule {
  bookstorePct: number; // Librería (default 30 en consignación, 0 en Store)
  nexoPct: number;      // Nexo (default 20 en consignación, 50 en Store)
  authorPct: number;    // Autor (default 50 en ambos)
}

export interface Book {
  id: string;
  isbn: string;
  title: string;
  author: string;
  type: BookType;
  genre: string;
  price: number;        // PVP / Precio final
  minStock: number;
  coverUrl?: string;
  sitioSimpleId?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface Location {
  id: string;
  name: string;
  isDepot: boolean;     // true únicamente para "Depósito Nexo"
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxId?: string;
  defaultSplit: SplitRule;
  active: boolean;
}

/**
 * Saldo de posesión por libro y ubicación.
 * El stock disponible para nexoliterario.store es SIEMPRE el saldo en Depósito Nexo.
 */
export interface StockBalance {
  bookId: string;
  locationId: string;
  quantity: number;
  updatedAt: string;
}

export interface Movement {
  id: string;
  date: string;
  bookId: string;
  isbn: string;
  bookTitle: string;
  type: MovementType;
  quantity: number;
  fromLocationId?: string;
  toLocationId?: string;
  channel?: SaleChannel;
  unitPrice?: number;
  userEmail: string;
  note?: string;
}

export interface PriceHistoryEntry {
  id: string;
  date: string;
  bookId: string;
  bookTitle: string;
  previousPrice: number;
  newPrice: number;
  reason?: string;
  userEmail: string;
}

export interface CartItem {
  bookId: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderItem {
  bookId: string;
  isbn: string;
  title: string;
  author: string;
  type: BookType;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  bookstoreAmount: number;
  nexoAmount: number;
  authorAmount: number;
}

export interface Order {
  id: string;
  number: string;
  date: string;
  channel: SaleChannel;
  locationId: string;      // Librería destino (o 'depot-nexo' si es Store)
  locationName: string;
  status: OrderStatus;
  split: SplitRule;
  items: OrderItem[];
  totalUnits: number;
  pvpTotal: number;
  bookstoreTotal: number;
  nexoTotal: number;
  authorTotal: number;
  notes?: string;
  externalRef?: string;    // ID orden SitioSimple si vino de nexoliterario.store
  createdBy: string;
  updatedAt: string;
}

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  addedAt: string;
}

export interface SyncLog {
  id: string;
  date: string;
  target: 'GOOGLE_SHEETS' | 'SITIOSIMPLE' | 'WEBHOOK_STORE';
  action: string;
  status: 'PENDIENTE' | 'OK' | 'ERROR';
  detail: string;
}

export interface IssuedQuote {
  id: string;
  date: string;
  tier: 'BASICO' | 'INTERMEDIO' | 'PREMIUM';
  authorName: string;
  bookTitle?: string;
  validityDays: number;
  editionItems: Array<{ title: string; price: number }>;
  printItems: Array<{ title: string; price: number }>;
  editionTotal: number;
  notes?: string;
  createdBy: string;
}

export type ActiveTab =
  | 'catalogo'
  | 'presupuestos'
  | 'escaner'
  | 'pedidos'
  | 'ventas'
  | 'posesion'
  | 'admin';
