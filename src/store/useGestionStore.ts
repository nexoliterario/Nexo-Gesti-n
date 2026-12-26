import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActiveTab,
  AuthorizedUser,
  Book,
  BookType,
  CartItem,
  IssuedQuote,
  Location,
  Movement,
  Order,
  OrderStatus,
  PriceHistoryEntry,
  SaleChannel,
  SplitRule,
  StockBalance,
  SyncLog,
  UserRole,
} from '../types/domain';
import {
  DEPOT_LOCATION_ID,
  SEED_BALANCES,
  SEED_BOOKS,
  SEED_LOCATIONS,
  SEED_USERS,
} from '../data/seedBooks';
import {
  DEFAULT_BOOKSTORE_SPLIT,
  STORE_SPLIT,
  computeSplit,
  normalizeIsbn,
  slugify,
} from '../utils/format';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  deleteBookFromSupabase,
  deleteLocationFromSupabase,
  deleteOrderFromSupabase,
  deleteQuoteFromSupabase,
  loadRemoteSnapshot,
  pushAuthorizedUserToSupabase,
  pushBalanceToSupabase,
  pushBookToSupabase,
  pushLocationToSupabase,
  pushMovementToSupabase,
  pushOrderToSupabase,
  pushPriceHistoryToSupabase,
  pushQuoteToSupabase,
  updateOrderInSupabase,
} from '../services/supabaseSync';

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'success' | 'info' | 'warning';
}

interface GestionState {
  currentUser: AuthorizedUser | null;
  authError: string | null;
  authChecking: boolean;
  activeTab: ActiveTab;
  toast: ToastMessage | null;

  books: Book[];
  locations: Location[];
  balances: StockBalance[];
  movements: Movement[];
  priceHistory: PriceHistoryEntry[];
  orders: Order[];
  issuedQuotes: IssuedQuote[];
  users: AuthorizedUser[];
  syncLogs: SyncLog[];

  // Carrito actual
  cartChannel: SaleChannel;
  cartLocationId: string;
  cartSplit: SplitRule;
  cartNotes: string;
  cartItems: CartItem[];

  // Auth / Navigation
  setActiveTab: (tab: ActiveTab) => void;
  showToast: (text: string, kind?: ToastMessage['kind']) => void;
  clearToast: () => void;
  loginAsEmail: (email: string, displayName?: string) => { ok: boolean; error?: string };
  setAuthenticatedUser: (user: AuthorizedUser | null) => void;
  setAuthError: (error: string | null) => void;
  setAuthChecking: (checking: boolean) => void;
  hydrateFromSupabase: () => Promise<void>;
  logout: () => void;

  // Helpers
  getDepotStock: (bookId: string) => number;
  getConsignedStock: (bookId: string) => number;
  getTotalStock: (bookId: string) => number;
  getLocationStock: (bookId: string, locationId: string) => number;

  // Catalog & Prices
  upsertBook: (book: Omit<Book, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }) => void;
  updateBookPrice: (bookId: string, newPrice: number, reason?: string) => void;
  bulkUpdatePrices: (
    percentDelta: number,
    filterType: 'ALL' | BookType,
    roundTo: number,
    reason?: string
  ) => void;
  assignBookIsbn: (bookId: string, isbn: string) => void;
  deleteBook: (bookId: string) => void;

  // Stock & Custody Movements
  adjustDepotStock: (bookId: string, delta: number, mode: 'INGRESO' | 'AJUSTE', note?: string) => void;
  setDepotStockExact: (bookId: string, exactQty: number, note?: string) => void;
  setLocationStockExact: (bookId: string, locationId: string, exactQty: number, note?: string) => void;
  transferReturnFromLocation: (bookId: string, locationId: string, qty: number, note?: string) => void;
  liquidateSaleFromLocation: (bookId: string, locationId: string, qty: number, note?: string) => void;
  recordStoreSale: (bookId: string, qty: number, externalRef?: string) => void;
  registerSalesReport: (params: {
    channel: SaleChannel;
    locationId: string;
    paymentDate: string;
    items: Array<{ bookId: string; quantity: number }>;
    notes?: string;
  }) => Order | null;
  registerReturnBatch: (params: {
    locationId: string;
    items: Array<{ bookId: string; quantity: number }>;
    notes?: string;
  }) => Order | null;

  // Locations (LibrerÃ­as)
  addLocation: (loc: Omit<Location, 'id' | 'isDepot' | 'active'>) => Location;
  updateLocation: (id: string, patch: Partial<Location>) => void;
  deleteLocation: (id: string) => void;

  // Cart & Orders
  setCartChannel: (channel: SaleChannel) => void;
  setCartLocation: (locationId: string) => void;
  setCartSplit: (split: SplitRule) => void;
  setCartNotes: (notes: string) => void;
  addToCart: (bookId: string, qty?: number) => void;
  updateCartQty: (bookId: string, qty: number) => void;
  removeFromCart: (bookId: string) => void;
  clearCart: () => void;
  confirmCartOrder: (status?: OrderStatus) => Order | null;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderDetails: (orderId: string, patch: Partial<Pick<Order, 'notes' | 'status'>>) => void;
  deleteOrder: (orderId: string) => void;

  // Issued Quotes (Presupuestos)
  recordIssuedQuote: (quote: Omit<IssuedQuote, 'id' | 'date' | 'createdBy'>) => void;
  deleteIssuedQuote: (id: string) => void;

  // Admin Users
  addAuthorizedUser: (email: string, name: string, role: UserRole) => void;
  updateAuthorizedUser: (id: string, patch: Partial<Pick<AuthorizedUser, 'role' | 'active' | 'name'>>) => void;

  // Sync logs
  pushSyncLog: (target: SyncLog['target'], action: string, detail: string, status?: SyncLog['status']) => void;
  triggerManualSync: (target: 'GOOGLE_SHEETS' | 'SITIOSIMPLE') => void;
}

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function setBalanceQty(
  balances: StockBalance[],
  bookId: string,
  locationId: string,
  newQty: number,
  now: string
): StockBalance[] {
  const safeQty = Math.max(0, Math.round(newQty));
  const idx = balances.findIndex((b) => b.bookId === bookId && b.locationId === locationId);
  if (idx >= 0) {
    if (safeQty === 0) {
      return balances.filter((_, i) => i !== idx);
    }
    const next = [...balances];
    next[idx] = { ...next[idx], quantity: safeQty, updatedAt: now };
    return next;
  }
  if (safeQty === 0) return balances;
  return [...balances, { bookId, locationId, quantity: safeQty, updatedAt: now }];
}

export const useGestionStore = create<GestionState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      authError: null,
      authChecking: false,
      activeTab: 'catalogo',
      toast: null,

      books: SEED_BOOKS,
      locations: SEED_LOCATIONS,
      balances: SEED_BALANCES,
      movements: [],
      priceHistory: [],
      orders: [],
      issuedQuotes: [],
      users: SEED_USERS,
      syncLogs: [],

      cartChannel: 'LIBRERIA',
      cartLocationId: SEED_LOCATIONS[1]?.id || DEPOT_LOCATION_ID,
      cartSplit: DEFAULT_BOOKSTORE_SPLIT,
      cartNotes: '',
      cartItems: [],

      setActiveTab: (tab) => set({ activeTab: tab }),

      showToast: (text, kind = 'success') => {
        const id = uid('toast');
        set({ toast: { id, text, kind } });
        setTimeout(() => {
          if (get().toast?.id === id) set({ toast: null });
        }, 3200);
      },

      clearToast: () => set({ toast: null }),

      loginAsEmail: (email, displayName) => {
        const normalized = email.trim().toLowerCase();
        const found = get().users.find((u) => u.email.toLowerCase() === normalized);
        if (!found) {
          return {
            ok: false,
            error: 'Este correo de Google no estÃ¡ en la lista blanca. Pedile acceso al administrador.',
          };
        }
        if (!found.active) {
          return {
            ok: false,
            error: 'Esta cuenta fue desactivada por el administrador.',
          };
        }
        const activeUser = displayName ? { ...found, name: displayName } : found;
        set({ currentUser: activeUser });
        return { ok: true };
      },

      setAuthenticatedUser: (user) => set({ currentUser: user, authError: null, authChecking: false }),
      setAuthError: (error) => set({ authError: error, authChecking: false }),
      setAuthChecking: (checking) => set({ authChecking: checking }),

      hydrateFromSupabase: async () => {
        if (!isSupabaseConfigured) return;
        const snap = await loadRemoteSnapshot();
        if (!snap) return;
        set((state) => {
          // Conserva movimientos locales recientes si la tabla remota todavÃ­a no los refleja
          const remoteMovKeys = new Set(
            snap.movements.map((m) => `${m.bookId}|${m.type}|${m.quantity}|${m.note || ''}`)
          );
          const pendingLocalMovs = state.movements.filter(
            (m) => !remoteMovKeys.has(`${m.bookId}|${m.type}|${m.quantity}|${m.note || ''}`)
          );
          const mergedMovements = [...pendingLocalMovs, ...snap.movements]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 500);

          return {
            books: snap.books.length > 0 ? snap.books : state.books,
            locations: snap.locations.length > 0 ? snap.locations : state.locations,
            balances: snap.balances,
            orders: snap.orders,
            issuedQuotes: snap.issuedQuotes.length > 0 ? snap.issuedQuotes : state.issuedQuotes,
            movements: mergedMovements,
            priceHistory: snap.priceHistory,
            users: snap.users.length > 0 ? snap.users : state.users,
            syncLogs: snap.syncLogs,
          };
        });
      },

      logout: () => {
        if (isSupabaseConfigured && supabase) {
          void supabase.auth.signOut();
        }
        set({ currentUser: null });
      },

      getLocationStock: (bookId, locationId) => {
        return (
          get().balances.find((b) => b.bookId === bookId && b.locationId === locationId)
            ?.quantity || 0
        );
      },

      getDepotStock: (bookId) => {
        const depotIds = new Set(
          get()
            .locations.filter((l) => l.isDepot)
            .map((l) => l.id)
        );
        if (depotIds.size === 0) depotIds.add(DEPOT_LOCATION_ID);
        return get()
          .balances.filter((b) => b.bookId === bookId && depotIds.has(b.locationId))
          .reduce((acc, b) => acc + b.quantity, 0);
      },

      getConsignedStock: (bookId) => {
        const depotIds = new Set(
          get()
            .locations.filter((l) => l.isDepot)
            .map((l) => l.id)
        );
        if (depotIds.size === 0) depotIds.add(DEPOT_LOCATION_ID);
        return get()
          .balances.filter((b) => b.bookId === bookId && !depotIds.has(b.locationId))
          .reduce((acc, b) => acc + b.quantity, 0);
      },

      getTotalStock: (bookId) => get().getDepotStock(bookId) + get().getConsignedStock(bookId),

      upsertBook: (input) => {
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        const cleanIsbn = normalizeIsbn(input.isbn || '');
        const targetId = input.id || slugify(input.title);

        set((state) => {
          const exists = state.books.some((b) => b.id === targetId);
          const updatedBook: Book = {
            ...input,
            id: targetId,
            isbn: cleanIsbn,
            updatedAt: now,
            updatedBy: userEmail,
          };
          const books = exists
            ? state.books.map((b) => (b.id === targetId ? updatedBook : b))
            : [updatedBook, ...state.books];

          return {
            books,
            syncLogs: [
              {
                id: uid('sync'),
                date: now,
                target: 'GOOGLE_SHEETS' as const,
                action: exists ? 'Actualizar libro' : 'Nuevo libro',
                detail: `${updatedBook.title} (${cleanIsbn || 'sin ISBN'})`,
                status: 'PENDIENTE' as const,
              },
              ...state.syncLogs,
            ].slice(0, 80),
          };
        });
        const savedBook = get().books.find((b) => b.id === targetId);
        if (savedBook) void pushBookToSupabase(savedBook);
        get().showToast(`Guardado: ${input.title}`);
      },

      updateBookPrice: (bookId, newPrice, reason = 'ActualizaciÃ³n manual') => {
        const book = get().books.find((b) => b.id === bookId);
        if (!book || book.price === newPrice) return;
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';

        set((state) => ({
          books: state.books.map((b) =>
            b.id === bookId ? { ...b, price: Math.max(0, Math.round(newPrice)), updatedAt: now, updatedBy: userEmail } : b
          ),
          priceHistory: [
            {
              id: uid('ph'),
              date: now,
              bookId,
              bookTitle: book.title,
              previousPrice: book.price,
              newPrice: Math.max(0, Math.round(newPrice)),
              reason,
              userEmail,
            },
            ...state.priceHistory,
          ].slice(0, 200),
          syncLogs: [
            {
              id: uid('sync'),
              date: now,
              target: 'SITIOSIMPLE' as const,
              action: 'Actualizar precio',
              detail: `${book.title}: $${book.price} â†’ $${newPrice}`,
              status: 'PENDIENTE' as const,
            },
            {
              id: uid('sync'),
              date: now,
              target: 'GOOGLE_SHEETS' as const,
              action: 'Actualizar precio',
              detail: `${book.title}: $${book.price} â†’ $${newPrice}`,
              status: 'PENDIENTE' as const,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        }));
        const updatedBook = get().books.find((b) => b.id === bookId);
        if (updatedBook) void pushBookToSupabase(updatedBook);
        const latestPh = get().priceHistory[0];
        if (latestPh && latestPh.bookId === bookId) void pushPriceHistoryToSupabase(latestPh);
        get().showToast(`Precio actualizado en ${book.title}`);
      },

      bulkUpdatePrices: (percentDelta, filterType, roundTo, reason = 'Ajuste masivo') => {
        if (!percentDelta || percentDelta === 0) return;
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        let affected = 0;

        set((state) => {
          const newHistory: PriceHistoryEntry[] = [];
          const books = state.books.map((b) => {
            if (b.price <= 0) return b;
            if (filterType !== 'ALL' && b.type !== filterType) return b;
            const raw = b.price * (1 + percentDelta / 100);
            const rounded = roundTo > 1 ? Math.round(raw / roundTo) * roundTo : Math.round(raw);
            if (rounded === b.price) return b;
            affected++;
            newHistory.push({
              id: uid('ph'),
              date: now,
              bookId: b.id,
              bookTitle: b.title,
              previousPrice: b.price,
              newPrice: rounded,
              reason: `${reason} (${percentDelta > 0 ? '+' : ''}${percentDelta}%)`,
              userEmail,
            });
            return { ...b, price: rounded, updatedAt: now, updatedBy: userEmail };
          });

          return {
            books,
            priceHistory: [...newHistory, ...state.priceHistory].slice(0, 200),
            syncLogs: affected
              ? [
                  {
                    id: uid('sync'),
                    date: now,
                    target: 'GOOGLE_SHEETS' as const,
                    action: 'Ajuste masivo de precios',
                    detail: `${affected} tÃ­tulos (${percentDelta > 0 ? '+' : ''}${percentDelta}% Â· ${filterType})`,
                    status: 'PENDIENTE' as const,
                  },
                  {
                    id: uid('sync'),
                    date: now,
                    target: 'SITIOSIMPLE' as const,
                    action: 'Ajuste masivo de precios',
                    detail: `${affected} tÃ­tulos (${percentDelta > 0 ? '+' : ''}${percentDelta}% Â· ${filterType})`,
                    status: 'PENDIENTE' as const,
                  },
                  ...state.syncLogs,
                ].slice(0, 80)
              : state.syncLogs,
          };
        });

        get().showToast(`Se actualizaron ${affected} precios`);
      },

      assignBookIsbn: (bookId, isbn) => {
        const clean = normalizeIsbn(isbn);
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        set((state) => ({
          books: state.books.map((b) =>
            b.id === bookId ? { ...b, isbn: clean, updatedAt: now, updatedBy: userEmail } : b
          ),
        }));
        const updatedBook = get().books.find((b) => b.id === bookId);
        if (updatedBook) void pushBookToSupabase(updatedBook);
        get().showToast(`ISBN guardado: ${clean || 'vacÃ­o'}`);
      },

      deleteBook: (bookId) => {
        const target = get().books.find((b) => b.id === bookId);
        if (!target) return;
        set((state) => ({
          books: state.books.filter((b) => b.id !== bookId),
          balances: state.balances.filter((b) => b.bookId !== bookId),
          cartItems: state.cartItems.filter((ci) => ci.bookId !== bookId),
        }));
        void deleteBookFromSupabase(bookId);
        get().showToast(`TÃ­tulo eliminado: ${target.title}`, 'info');
      },

      adjustDepotStock: (bookId, delta, mode, note) => {
        const book = get().books.find((b) => b.id === bookId);
        if (!book || delta === 0) return;
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        const current = get().getDepotStock(bookId);
        const nextQty = Math.max(0, current + delta);

        set((state) => ({
          balances: setBalanceQty(state.balances, bookId, DEPOT_LOCATION_ID, nextQty, now),
          movements: [
            {
              id: uid('mov'),
              date: now,
              bookId,
              isbn: book.isbn,
              bookTitle: book.title,
              type: mode,
              quantity: delta,
              toLocationId: delta > 0 ? DEPOT_LOCATION_ID : undefined,
              fromLocationId: delta < 0 ? DEPOT_LOCATION_ID : undefined,
              userEmail,
              note,
            },
            ...state.movements,
          ].slice(0, 500),
          syncLogs: [
            {
              id: uid('sync'),
              date: now,
              target: 'SITIOSIMPLE' as const,
              action: 'Sync STOCK_NEXO',
              detail: `${book.title}: ${nextQty} u. disponibles`,
              status: 'PENDIENTE' as const,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        }));
        void pushBalanceToSupabase(bookId, DEPOT_LOCATION_ID, nextQty);
        const latestMov = get().movements[0];
        if (latestMov && latestMov.bookId === bookId) void pushMovementToSupabase(latestMov);
      },

      setDepotStockExact: (bookId, exactQty, note = 'Conteo de inventario') => {
        const current = get().getDepotStock(bookId);
        const delta = Math.max(0, Math.round(exactQty)) - current;
        if (delta === 0) return;
        get().adjustDepotStock(bookId, delta, 'AJUSTE', note);
      },

      setLocationStockExact: (bookId, locationId, exactQty, note) => {
        if (locationId === DEPOT_LOCATION_ID) {
          get().setDepotStockExact(bookId, exactQty, note);
          return;
        }
        const book = get().books.find((b) => b.id === bookId);
        const loc = get().locations.find((l) => l.id === locationId);
        if (!book || !loc) return;
        const safeQty = Math.max(0, Math.round(exactQty));
        const current = get().getLocationStock(bookId, locationId);
        const delta = safeQty - current;
        if (delta === 0) return;

        const now = new Date().toISOString();
        const userLabel = get().currentUser
          ? `${get().currentUser!.name} (${get().currentUser!.email})`
          : 'sistema';

        const mov: Movement = {
          id: uid('mov'),
          date: now,
          bookId,
          isbn: book.isbn,
          bookTitle: book.title,
          type: 'AJUSTE',
          quantity: delta,
          toLocationId: delta > 0 ? locationId : undefined,
          fromLocationId: delta < 0 ? locationId : undefined,
          userEmail: userLabel,
          note: note || `Ajuste manual en ${loc.name} (${current} â†’ ${safeQty} u.)`,
        };

        set((state) => ({
          balances: setBalanceQty(state.balances, bookId, locationId, safeQty, now),
          movements: [mov, ...state.movements].slice(0, 500),
          syncLogs: [
            {
              id: uid('sync'),
              date: now,
              target: 'GOOGLE_SHEETS' as const,
              action: `Ajuste stock en ${loc.name}`,
              detail: `${book.title}: ${current} â†’ ${safeQty} u. (${userLabel})`,
              status: 'PENDIENTE' as const,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        }));

        void pushBalanceToSupabase(bookId, locationId, safeQty).then((err) => {
          if (err) get().showToast(`Error guardando stock: ${err}`, 'warning');
        });
        void pushMovementToSupabase(mov).then((err) => {
          if (err) get().showToast(`Error guardando log: ${err}`, 'warning');
        });
      },

      transferReturnFromLocation: (bookId, locationId, qty, note) => {
        if (qty <= 0 || locationId === DEPOT_LOCATION_ID) return;
        const book = get().books.find((b) => b.id === bookId);
        const loc = get().locations.find((l) => l.id === locationId);
        if (!book || !loc) return;
        const available = get().getLocationStock(bookId, locationId);
        const moveQty = Math.min(qty, available);
        if (moveQty <= 0) return;
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        const depotNext = get().getDepotStock(bookId) + moveQty;

        set((state) => {
          let balances = setBalanceQty(state.balances, bookId, locationId, available - moveQty, now);
          balances = setBalanceQty(balances, bookId, DEPOT_LOCATION_ID, depotNext, now);
          return {
            balances,
            movements: [
              {
                id: uid('mov'),
                date: now,
                bookId,
                isbn: book.isbn,
                bookTitle: book.title,
                type: 'DEVOLUCION' as const,
                quantity: moveQty,
                fromLocationId: locationId,
                toLocationId: DEPOT_LOCATION_ID,
                userEmail,
                note: note || `DevoluciÃ³n desde ${loc.name}`,
              },
              ...state.movements,
            ].slice(0, 500),
            syncLogs: [
              {
                id: uid('sync'),
                date: now,
                target: 'SITIOSIMPLE' as const,
                action: 'Stock recuperado por devoluciÃ³n',
                detail: `${book.title}: ${depotNext} u. en DepÃ³sito Nexo`,
                status: 'PENDIENTE' as const,
              },
              ...state.syncLogs,
            ].slice(0, 80),
          };
        });
        get().showToast(`Devueltos ${moveQty} u. de "${book.title}" a DepÃ³sito Nexo`);
      },

      liquidateSaleFromLocation: (bookId, locationId, qty, note) => {
        if (qty <= 0 || locationId === DEPOT_LOCATION_ID) return;
        const book = get().books.find((b) => b.id === bookId);
        const loc = get().locations.find((l) => l.id === locationId);
        if (!book || !loc) return;
        const available = get().getLocationStock(bookId, locationId);
        const soldQty = Math.min(qty, available);
        if (soldQty <= 0) return;

        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'sistema';
        const subtotal = book.price * soldQty;
        const split = loc.defaultSplit || DEFAULT_BOOKSTORE_SPLIT;
        const { bookstoreAmount, nexoAmount, authorAmount } = computeSplit(subtotal, split);
        const orderNumber = `LIQ-${String(get().orders.length + 1).padStart(4, '0')}`;

        set((state) => ({
          balances: setBalanceQty(state.balances, bookId, locationId, available - soldQty, now),
          movements: [
            {
              id: uid('mov'),
              date: now,
              bookId,
              isbn: book.isbn,
              bookTitle: book.title,
              type: 'VENTA_LIBRERIA' as const,
              quantity: -soldQty,
              fromLocationId: locationId,
              channel: 'LIBRERIA' as const,
              unitPrice: book.price,
              userEmail,
              note: note || `LiquidaciÃ³n en ${loc.name}`,
            },
            ...state.movements,
          ].slice(0, 500),
          orders: [
            {
              id: uid('ord'),
              number: orderNumber,
              date: now,
              channel: 'LIBRERIA',
              locationId,
              locationName: loc.name,
              status: 'LIQUIDADO',
              split,
              items: [
                {
                  bookId,
                  isbn: book.isbn,
                  title: book.title,
                  author: book.author,
                  type: book.type,
                  quantity: soldQty,
                  unitPrice: book.price,
                  subtotal,
                  bookstoreAmount,
                  nexoAmount,
                  authorAmount,
                },
              ],
              totalUnits: soldQty,
              pvpTotal: subtotal,
              bookstoreTotal: bookstoreAmount,
              nexoTotal: nexoAmount,
              authorTotal: authorAmount,
              notes: note || 'LiquidaciÃ³n registrada desde PosesiÃ³n',
              createdBy: userEmail,
              updatedAt: now,
            },
            ...state.orders,
          ],
        }));
        get().showToast(`Liquidada venta de ${soldQty} u. en ${loc.name}`);
      },

      recordStoreSale: (bookId, qty, externalRef) => {
        if (qty <= 0) return;
        const book = get().books.find((b) => b.id === bookId);
        if (!book) return;
        const now = new Date().toISOString();
        const userEmail = get().currentUser?.email || 'webhook@sitiosimple';
        const current = get().getDepotStock(bookId);
        const nextQty = Math.max(0, current - qty);
        const subtotal = book.price * qty;
        const { bookstoreAmount, nexoAmount, authorAmount } = computeSplit(subtotal, STORE_SPLIT);
        const orderNumber = `STR-${String(get().orders.length + 1).padStart(4, '0')}`;

        set((state) => ({
          balances: setBalanceQty(state.balances, bookId, DEPOT_LOCATION_ID, nextQty, now),
          movements: [
            {
              id: uid('mov'),
              date: now,
              bookId,
              isbn: book.isbn,
              bookTitle: book.title,
              type: 'VENTA_STORE' as const,
              quantity: -qty,
              fromLocationId: DEPOT_LOCATION_ID,
              channel: 'STORE' as const,
              unitPrice: book.price,
              userEmail,
              note: externalRef ? `Orden Store #${externalRef}` : 'Venta nexoliterario.store',
            },
            ...state.movements,
          ].slice(0, 500),
          orders: [
            {
              id: uid('ord'),
              number: orderNumber,
              date: now,
              channel: 'STORE',
              locationId: DEPOT_LOCATION_ID,
              locationName: 'nexoliterario.store',
              status: 'LIQUIDADO',
              split: STORE_SPLIT,
              items: [
                {
                  bookId,
                  isbn: book.isbn,
                  title: book.title,
                  author: book.author,
                  type: book.type,
                  quantity: qty,
                  unitPrice: book.price,
                  subtotal,
                  bookstoreAmount,
                  nexoAmount,
                  authorAmount,
                },
              ],
              totalUnits: qty,
              pvpTotal: subtotal,
              bookstoreTotal: bookstoreAmount,
              nexoTotal: nexoAmount,
              authorTotal: authorAmount,
              externalRef,
              createdBy: userEmail,
              updatedAt: now,
            },
            ...state.orders,
          ],
        }));
        void pushBalanceToSupabase(bookId, DEPOT_LOCATION_ID, nextQty);
        const latestMov = get().movements[0];
        if (latestMov && latestMov.bookId === bookId) void pushMovementToSupabase(latestMov);
        const latestOrder = get().orders[0];
        if (latestOrder && latestOrder.number === orderNumber) void pushOrderToSupabase(latestOrder);
      },

      registerSalesReport: ({ channel, locationId, paymentDate, items, notes }) => {
        const valid = items.filter((i) => i.quantity > 0);
        if (valid.length === 0) return null;
        const state = get();
        const isStore = channel === 'STORE' || locationId === DEPOT_LOCATION_ID;
        const loc = state.locations.find((l) => l.id === (isStore ? DEPOT_LOCATION_ID : locationId));
        if (!loc) return null;

        const split = isStore ? STORE_SPLIT : loc.defaultSplit || DEFAULT_BOOKSTORE_SPLIT;
        const isoDate = paymentDate
          ? new Date(`${paymentDate}T12:00:00`).toISOString()
          : new Date().toISOString();
        const now = new Date().toISOString();
        const userLabel = state.currentUser
          ? `${state.currentUser.name} (${state.currentUser.email})`
          : 'sistema';

        let nextBalances = [...state.balances];
        const newMovs: Movement[] = [];
        const orderItems = valid
          .map((ci) => {
            const book = state.books.find((b) => b.id === ci.bookId);
            if (!book) return null;
            const currentLocQty =
              nextBalances.find((b) => b.bookId === book.id && b.locationId === loc.id)?.quantity || 0;
            const soldQty = ci.quantity;
            const nextQty = Math.max(0, currentLocQty - soldQty);
            nextBalances = setBalanceQty(nextBalances, book.id, loc.id, nextQty, now);

            const subtotal = book.price * soldQty;
            const { bookstoreAmount, nexoAmount, authorAmount } = computeSplit(subtotal, split);

            newMovs.push({
              id: uid('mov'),
              date: isoDate,
              bookId: book.id,
              isbn: book.isbn,
              bookTitle: book.title,
              type: isStore ? 'VENTA_STORE' : 'VENTA_LIBRERIA',
              quantity: -soldQty,
              fromLocationId: loc.id,
              channel: isStore ? 'STORE' : 'LIBRERIA',
              unitPrice: book.price,
              userEmail: userLabel,
              note: notes?.trim()
                ? `Venta ${loc.name} Â· Pago ${paymentDate} Â· ${notes.trim()}`
                : `Reporte venta ${loc.name} Â· Pago ${paymentDate}`,
            });

            return {
              bookId: book.id,
              isbn: book.isbn,
              title: book.title,
              author: book.author,
              type: book.type,
              quantity: soldQty,
              unitPrice: book.price,
              subtotal,
              bookstoreAmount,
              nexoAmount,
              authorAmount,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        if (orderItems.length === 0) return null;

        const order: Order = {
          id: uid('ord'),
          number: `${isStore ? 'STR' : 'VTA'}-${String(state.orders.length + 1).padStart(4, '0')}`,
          date: isoDate,
          channel: isStore ? 'STORE' : 'LIBRERIA',
          locationId: loc.id,
          locationName: isStore ? 'nexoliterario.store' : loc.name,
          status: 'LIQUIDADO',
          split,
          items: orderItems,
          totalUnits: orderItems.reduce((s, i) => s + i.quantity, 0),
          pvpTotal: orderItems.reduce((s, i) => s + i.subtotal, 0),
          bookstoreTotal: orderItems.reduce((s, i) => s + i.bookstoreAmount, 0),
          nexoTotal: orderItems.reduce((s, i) => s + i.nexoAmount, 0),
          authorTotal: orderItems.reduce((s, i) => s + i.authorAmount, 0),
          notes: notes?.trim() || `Pago recibido el ${paymentDate}`,
          createdBy: userLabel,
          updatedAt: now,
        };

        set({
          orders: [order, ...state.orders],
          balances: nextBalances,
          movements: [...newMovs, ...state.movements].slice(0, 500),
        });

        void pushOrderToSupabase(order);
        for (const item of orderItems) {
          const updatedQty =
            nextBalances.find((b) => b.bookId === item.bookId && b.locationId === loc.id)?.quantity || 0;
          void pushBalanceToSupabase(item.bookId, loc.id, updatedQty);
        }
        for (const mov of newMovs) {
          void pushMovementToSupabase(mov);
        }
        get().showToast(`Reporte ${order.number} registrado (${order.totalUnits} u.)`);
        return order;
      },

      registerReturnBatch: ({ locationId, items, notes }) => {
        if (locationId === DEPOT_LOCATION_ID) return null;
        const valid = items.filter((i) => i.quantity > 0);
        if (valid.length === 0) return null;
        const state = get();
        const loc = state.locations.find((l) => l.id === locationId);
        if (!loc) return null;

        const now = new Date().toISOString();
        const userLabel = state.currentUser
          ? `${state.currentUser.name} (${state.currentUser.email})`
          : 'sistema';

        let nextBalances = [...state.balances];
        const newMovs: Movement[] = [];
        const returnItems = valid
          .map((ci) => {
            const book = state.books.find((b) => b.id === ci.bookId);
            if (!book) return null;
            const libQty =
              nextBalances.find((b) => b.bookId === book.id && b.locationId === locationId)?.quantity || 0;
            const moveQty = Math.min(ci.quantity, libQty);
            if (moveQty <= 0) return null;

            const depotQty =
              nextBalances.find((b) => b.bookId === book.id && b.locationId === DEPOT_LOCATION_ID)
                ?.quantity || 0;

            nextBalances = setBalanceQty(nextBalances, book.id, locationId, libQty - moveQty, now);
            nextBalances = setBalanceQty(
              nextBalances,
              book.id,
              DEPOT_LOCATION_ID,
              depotQty + moveQty,
              now
            );

            newMovs.push({
              id: uid('mov'),
              date: now,
              bookId: book.id,
              isbn: book.isbn,
              bookTitle: book.title,
              type: 'DEVOLUCION',
              quantity: moveQty,
              fromLocationId: locationId,
              toLocationId: DEPOT_LOCATION_ID,
              userEmail: userLabel,
              note: notes?.trim()
                ? `DevoluciÃ³n desde ${loc.name} Â· ${notes.trim()}`
                : `DevoluciÃ³n desde ${loc.name} â†’ DepÃ³sito Nexo`,
            });

            return {
              bookId: book.id,
              isbn: book.isbn,
              title: book.title,
              author: book.author,
              type: book.type,
              quantity: moveQty,
              unitPrice: book.price,
              subtotal: book.price * moveQty,
              bookstoreAmount: 0,
              nexoAmount: 0,
              authorAmount: 0,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        if (returnItems.length === 0) return null;

        const order: Order = {
          id: uid('ord'),
          number: `DEV-${String(state.orders.length + 1).padStart(4, '0')}`,
          date: now,
          channel: 'LIBRERIA',
          locationId: loc.id,
          locationName: loc.name,
          status: 'CONFIRMADO',
          split: loc.defaultSplit || DEFAULT_BOOKSTORE_SPLIT,
          items: returnItems,
          totalUnits: returnItems.reduce((s, i) => s + i.quantity, 0),
          pvpTotal: returnItems.reduce((s, i) => s + i.subtotal, 0),
          bookstoreTotal: 0,
          nexoTotal: 0,
          authorTotal: 0,
          notes: notes?.trim()
            ? `DEVOLUCIÃ“N Â· ${notes.trim()}`
            : `DevoluciÃ³n de ${loc.name} a DepÃ³sito Nexo`,
          createdBy: userLabel,
          updatedAt: now,
        };

        set({
          orders: [order, ...state.orders],
          balances: nextBalances,
          movements: [...newMovs, ...state.movements].slice(0, 500),
        });

        void pushOrderToSupabase(order);
        for (const item of returnItems) {
          const libNow =
            nextBalances.find((b) => b.bookId === item.bookId && b.locationId === locationId)?.quantity || 0;
          const depotNow =
            nextBalances.find((b) => b.bookId === item.bookId && b.locationId === DEPOT_LOCATION_ID)
              ?.quantity || 0;
          void pushBalanceToSupabase(item.bookId, locationId, libNow);
          void pushBalanceToSupabase(item.bookId, DEPOT_LOCATION_ID, depotNow);
        }
        for (const mov of newMovs) {
          void pushMovementToSupabase(mov);
        }
        get().showToast(`DevoluciÃ³n ${order.number}: ${order.totalUnits} u. regresaron a DepÃ³sito Nexo`);
        return order;
      },

      addLocation: (input) => {
        const newLoc: Location = {
          ...input,
          id: slugify(input.name) || uid('lib'),
          isDepot: false,
          active: true,
        };
        set((state) => ({ locations: [...state.locations, newLoc] }));
        void pushLocationToSupabase(newLoc);
        get().showToast(`LibrerÃ­a agregada: ${newLoc.name}`);
        return newLoc;
      },

      updateLocation: (id, patch) => {
        set((state) => ({
          locations: state.locations.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }));
        get().showToast('LibrerÃ­a actualizada');
      },

      deleteLocation: (id) => {
        if (id === DEPOT_LOCATION_ID) return;
        const target = get().locations.find((l) => l.id === id);
        if (!target) return;
        set((state) => ({
          locations: state.locations.filter((l) => l.id !== id),
          balances: state.balances.filter((b) => b.locationId !== id),
          cartLocationId:
            state.cartLocationId === id
              ? state.locations.find((l) => l.id !== id && !l.isDepot)?.id || DEPOT_LOCATION_ID
              : state.cartLocationId,
        }));
        void deleteLocationFromSupabase(id);
        get().showToast(`LibrerÃ­a eliminada: ${target.name}`, 'info');
      },

      setCartChannel: (channel) => {
        const locs = get().locations.filter((l) => !l.isDepot && l.active);
        const targetLoc = channel === 'STORE' ? DEPOT_LOCATION_ID : locs[0]?.id || DEPOT_LOCATION_ID;
        set({
          cartChannel: channel,
          cartLocationId: targetLoc,
          cartSplit: channel === 'STORE' ? STORE_SPLIT : DEFAULT_BOOKSTORE_SPLIT,
        });
      },

      setCartLocation: (locationId) => {
        const loc = get().locations.find((l) => l.id === locationId);
        if (!loc) return;
        set({
          cartLocationId: locationId,
          cartChannel: loc.isDepot ? 'STORE' : 'LIBRERIA',
          cartSplit: loc.defaultSplit,
        });
      },

      setCartSplit: (split) => set({ cartSplit: split }),
      setCartNotes: (notes) => set({ cartNotes: notes }),

      addToCart: (bookId, qty = 1) => {
        const book = get().books.find((b) => b.id === bookId);
        if (!book) return;
        set((state) => {
          const existing = state.cartItems.find((i) => i.bookId === bookId);
          if (existing) {
            return {
              cartItems: state.cartItems.map((i) =>
                i.bookId === bookId ? { ...i, quantity: i.quantity + qty } : i
              ),
            };
          }
          return {
            cartItems: [...state.cartItems, { bookId, quantity: qty, unitPrice: book.price }],
          };
        });
        get().showToast(`Sumado al remito: ${book.title}`);
      },

      updateCartQty: (bookId, qty) => {
        if (qty <= 0) {
          get().removeFromCart(bookId);
          return;
        }
        set((state) => ({
          cartItems: state.cartItems.map((i) => (i.bookId === bookId ? { ...i, quantity: qty } : i)),
        }));
      },

      removeFromCart: (bookId) => {
        set((state) => ({
          cartItems: state.cartItems.filter((i) => i.bookId !== bookId),
        }));
      },

      clearCart: () => set({ cartItems: [], cartNotes: '' }),

      confirmCartOrder: (status = 'CONFIRMADO') => {
        const state = get();
        if (state.cartItems.length === 0) return null;
        const loc = state.locations.find((l) => l.id === state.cartLocationId);
        if (!loc) return null;

        const now = new Date().toISOString();
        const userEmail = state.currentUser
          ? `${state.currentUser.name} (${state.currentUser.email})`
          : 'sistema';
        const isStore = state.cartChannel === 'STORE' || loc.isDepot;

        const items = state.cartItems
          .map((ci) => {
            const book = state.books.find((b) => b.id === ci.bookId);
            if (!book) return null;
            const subtotal = ci.unitPrice * ci.quantity;
            const { bookstoreAmount, nexoAmount, authorAmount } = computeSplit(
              subtotal,
              state.cartSplit
            );
            return {
              bookId: book.id,
              isbn: book.isbn,
              title: book.title,
              author: book.author,
              type: book.type,
              quantity: ci.quantity,
              unitPrice: ci.unitPrice,
              subtotal,
              bookstoreAmount,
              nexoAmount,
              authorAmount,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        const order: Order = {
          id: uid('ord'),
          number: `${isStore ? 'STR' : 'REM'}-${String(state.orders.length + 1).padStart(4, '0')}`,
          date: now,
          channel: isStore ? 'STORE' : 'LIBRERIA',
          locationId: loc.id,
          locationName: isStore ? 'nexoliterario.store' : loc.name,
          status: isStore && status === 'CONFIRMADO' ? 'LIQUIDADO' : status,
          split: { ...state.cartSplit },
          items,
          totalUnits: items.reduce((s, i) => s + i.quantity, 0),
          pvpTotal: items.reduce((s, i) => s + i.subtotal, 0),
          bookstoreTotal: items.reduce((s, i) => s + i.bookstoreAmount, 0),
          nexoTotal: items.reduce((s, i) => s + i.nexoAmount, 0),
          authorTotal: items.reduce((s, i) => s + i.authorAmount, 0),
          notes: state.cartNotes.trim() || undefined,
          createdBy: userEmail,
          updatedAt: now,
        };

        // Aplicar movimientos de posesiÃ³n y stock si no es borrador
        let nextBalances = [...state.balances];
        const nextMovements: Movement[] = [];
        if (status !== 'BORRADOR') {
          for (const item of items) {
            const depotNow =
              nextBalances.find((b) => b.bookId === item.bookId && b.locationId === DEPOT_LOCATION_ID)
                ?.quantity || 0;
            nextBalances = setBalanceQty(
              nextBalances,
              item.bookId,
              DEPOT_LOCATION_ID,
              Math.max(0, depotNow - item.quantity),
              now
            );

            if (!isStore) {
              const libNow =
                nextBalances.find((b) => b.bookId === item.bookId && b.locationId === loc.id)
                  ?.quantity || 0;
              nextBalances = setBalanceQty(
                nextBalances,
                item.bookId,
                loc.id,
                libNow + item.quantity,
                now
              );
            }

            nextMovements.push({
              id: uid('mov'),
              date: now,
              bookId: item.bookId,
              isbn: item.isbn,
              bookTitle: item.title,
              type: isStore ? 'VENTA_STORE' : 'CONSIGNACION',
              quantity: isStore ? -item.quantity : item.quantity,
              fromLocationId: DEPOT_LOCATION_ID,
              toLocationId: isStore ? undefined : loc.id,
              channel: isStore ? 'STORE' : 'LIBRERIA',
              unitPrice: item.unitPrice,
              userEmail,
              note: order.number,
            });
          }
        }

        set({
          orders: [order, ...state.orders],
          balances: nextBalances,
          movements: [...nextMovements, ...state.movements].slice(0, 500),
          cartItems: [],
          cartNotes: '',
          syncLogs: [
            {
              id: uid('sync'),
              date: now,
              target: 'GOOGLE_SHEETS' as const,
              action: `Pedido ${order.number}`,
              detail: `${order.locationName} Â· ${order.totalUnits} u.`,
              status: 'PENDIENTE' as const,
            },
            {
              id: uid('sync'),
              date: now,
              target: 'SITIOSIMPLE' as const,
              action: 'Actualizar STOCK_NEXO',
              detail: `Tras ${order.number} (${order.totalUnits} u.)`,
              status: 'PENDIENTE' as const,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        });

        void pushOrderToSupabase(order);
        for (const item of items) {
          const depotBal =
            nextBalances.find((b) => b.bookId === item.bookId && b.locationId === DEPOT_LOCATION_ID)
              ?.quantity || 0;
          void pushBalanceToSupabase(item.bookId, DEPOT_LOCATION_ID, depotBal);
          if (!isStore) {
            const libBal =
              nextBalances.find((b) => b.bookId === item.bookId && b.locationId === loc.id)
                ?.quantity || 0;
            void pushBalanceToSupabase(item.bookId, loc.id, libBal);
          }
        }
        for (const mov of nextMovements) {
          void pushMovementToSupabase(mov);
        }
        get().showToast(`Pedido ${order.number} guardado (${order.totalUnits} u.)`);
        return order;
      },

      updateOrderStatus: (orderId, status) => {
        const now = new Date().toISOString();
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId ? { ...o, status, updatedAt: now } : o
          ),
        }));
        const updated = get().orders.find((o) => o.id === orderId);
        if (updated) void updateOrderInSupabase(updated);
        get().showToast(`Estado actualizado a ${status}`);
      },

      updateOrderDetails: (orderId, patch) => {
        const now = new Date().toISOString();
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId ? { ...o, ...patch, updatedAt: now } : o
          ),
        }));
        const updated = get().orders.find((o) => o.id === orderId);
        if (updated) void updateOrderInSupabase(updated);
        get().showToast('Remito actualizado');
      },

      deleteOrder: (orderId) => {
        const target = get().orders.find((o) => o.id === orderId);
        if (!target) return;
        set((state) => ({
          orders: state.orders.filter((o) => o.id !== orderId),
        }));
        void deleteOrderFromSupabase(target);
        get().showToast(`Remito eliminado: ${target.number}`, 'info');
      },

      recordIssuedQuote: (quote) => {
        const currentUser = get().currentUser;
        const entry: IssuedQuote = {
          ...quote,
          id: uid('qte'),
          date: new Date().toISOString(),
          createdBy: currentUser ? `${currentUser.name} (${currentUser.email})` : 'sistema',
        };
        set((state) => ({
          issuedQuotes: [entry, ...state.issuedQuotes].slice(0, 200),
        }));
        void pushQuoteToSupabase(entry).then((err) => {
          if (err) get().showToast(`Error guardando presupuesto: ${err}`, 'warning');
        });
      },

      deleteIssuedQuote: (id) => {
        set((state) => ({
          issuedQuotes: state.issuedQuotes.filter((q) => q.id !== id),
        }));
        void deleteQuoteFromSupabase(id);
        get().showToast('Presupuesto eliminado del registro', 'info');
      },

      addAuthorizedUser: (email, name, role) => {
        const clean = email.trim().toLowerCase();
        if (!clean) return;
        const exists = get().users.some((u) => u.email.toLowerCase() === clean);
        if (exists) {
          get().showToast('Ese correo ya estÃ¡ registrado', 'warning');
          return;
        }
        set((state) => ({
          users: [
            ...state.users,
            {
              id: uid('usr'),
              email: clean,
              name: name.trim() || clean.split('@')[0],
              role,
              active: true,
              addedAt: new Date().toISOString(),
            },
          ],
        }));
        const createdUser = get().users.find((u) => u.email.toLowerCase() === clean);
        if (createdUser) void pushAuthorizedUserToSupabase(createdUser);
        get().showToast(`Usuario agregado: ${clean}`);
      },

      updateAuthorizedUser: (id, patch) => {
        set((state) => ({
          users: state.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
        }));
        const updatedUser = get().users.find((u) => u.id === id);
        if (updatedUser) void pushAuthorizedUserToSupabase(updatedUser);
        get().showToast('Permisos actualizados');
      },

      pushSyncLog: (target, action, detail, status = 'OK') => {
        set((state) => ({
          syncLogs: [
            {
              id: uid('sync'),
              date: new Date().toISOString(),
              target,
              action,
              detail,
              status,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        }));
      },

      triggerManualSync: (target) => {
        const now = new Date().toISOString();
        if (target === 'GOOGLE_SHEETS' && isSupabaseConfigured && supabase) {
          get().showToast('Sincronizando movimientos con Google Sheets...', 'info');
          void supabase.functions
            .invoke('sync-sheets')
            .then(({ data, error }) => {
              const ok = !error && data?.ok !== false;
              const detail = error
                ? error.message
                : data?.ok === false
                ? data?.error || 'Error en sync-sheets'
                : `Sincronizados ${data?.rowsSynced ?? 0} movimientos en hoja privada`;
              set((state) => ({
                syncLogs: [
                  {
                    id: uid('sync'),
                    date: new Date().toISOString(),
                    target: 'GOOGLE_SHEETS' as const,
                    action: 'Sync Google Sheets',
                    detail,
                    status: ok ? ('OK' as const) : ('ERROR' as const),
                  },
                  ...state.syncLogs,
                ].slice(0, 80),
              }));
              get().showToast(ok ? detail : `Error Sheets: ${detail}`, ok ? 'success' : 'warning');
            });
          return;
        }
        set((state) => ({
          syncLogs: [
            {
              id: uid('sync'),
              date: now,
              target,
              action: 'SincronizaciÃ³n manual',
              detail:
                target === 'GOOGLE_SHEETS'
                  ? 'Cola marcada para Edge Function sync-sheets (conectar Supabase)'
                  : 'Cola marcada para Edge Function sitiosimple-sync (conectar API Token)',
              status: 'OK' as const,
            },
            ...state.syncLogs,
          ].slice(0, 80),
        }));
        get().showToast(
          target === 'GOOGLE_SHEETS'
            ? 'SincronizaciÃ³n hacia Google Sheets encolada'
            : 'SincronizaciÃ³n hacia SitioSimple encolada',
          'info'
        );
      },
    }),
    {
      name: 'nexo-gestion-storage-v1',
      partialize: (state) => ({
        currentUser: state.currentUser,
        books: state.books,
        locations: state.locations,
        balances: state.balances,
        movements: state.movements,
        priceHistory: state.priceHistory,
        orders: state.orders,
        issuedQuotes: state.issuedQuotes,
        users: state.users,
        syncLogs: state.syncLogs,
        cartItems: state.cartItems,
        cartChannel: state.cartChannel,
        cartLocationId: state.cartLocationId,
        cartSplit: state.cartSplit,
        cartNotes: state.cartNotes,
      }),
    }
  )
);
