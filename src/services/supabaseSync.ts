import { supabase } from '../lib/supabase';
import type {
  AuthorizedUser,
  Book,
  IssuedQuote,
  Location,
  Movement,
  Order,
  OrderItem,
  PriceHistoryEntry,
  StockBalance,
  SyncLog,
} from '../types/domain';
import { DEFAULT_BOOKSTORE_SPLIT, STORE_SPLIT } from '../utils/format';

export interface RemoteSnapshot {
  books: Book[];
  locations: Location[];
  balances: StockBalance[];
  orders: Order[];
  issuedQuotes: IssuedQuote[];
  movements: Movement[];
  priceHistory: PriceHistoryEntry[];
  users: AuthorizedUser[];
  syncLogs: SyncLog[];
}

export interface AuthCheckResult {
  user: AuthorizedUser | null;
  reason?: 'NOT_FOUND' | 'ERROR';
  message?: string;
}

export async function fetchAuthorizedSessionUser(email: string): Promise<AuthCheckResult> {
  if (!supabase) return { user: null, reason: 'ERROR', message: 'Supabase no configurado' };
  const { data, error } = await supabase
    .from('authorized_users')
    .select('*')
    .ilike('email', email.trim())
    .eq('active', true)
    .maybeSingle();

  if (error) {
    console.error('Supabase authorized_users error:', error);
    return { user: null, reason: 'ERROR', message: error.message };
  }
  if (!data) {
    return { user: null, reason: 'NOT_FOUND' };
  }
  return {
    user: {
      id: data.id,
      email: data.email,
      name: data.name,
      role: data.role,
      active: data.active,
      addedAt: data.added_at,
    },
  };
}

export async function loadRemoteSnapshot(): Promise<RemoteSnapshot | null> {
  if (!supabase) return null;

  const [
    booksRes,
    locsRes,
    balsRes,
    ordersRes,
    itemsRes,
    movsRes,
    phRes,
    quotesRes,
    usersRes,
    logsRes,
  ] = await Promise.all([
    supabase.from('books').select('*').order('title'),
    supabase.from('locations').select('*').order('name'),
    supabase.from('stock_balances').select('*'),
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('order_items').select('*'),
    supabase.from('movements').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('price_history').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('quotes').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('authorized_users').select('*').order('added_at'),
    supabase.from('sync_logs').select('*').order('created_at', { ascending: false }).limit(80),
  ]);

  if (booksRes.error) {
    console.warn('Error loading Supabase snapshot:', booksRes.error.message);
    return null;
  }

  const books: Book[] = (booksRes.data || []).map((b) => ({
    id: b.id,
    isbn: b.isbn || '',
    title: b.title,
    author: b.author || 'Nexo Editorial',
    type: b.type,
    genre: b.genre || '',
    price: Number(b.price) || 0,
    minStock: Number(b.min_stock) || 3,
    coverUrl: b.cover_url || undefined,
    sitioSimpleId: b.sitiosimple_id || undefined,
    updatedAt: b.updated_at,
    updatedBy: b.updated_by || 'supabase',
  }));

  const locations: Location[] = (locsRes.data || []).map((l) => ({
    id: l.id,
    name: l.name,
    isDepot: Boolean(l.is_depot),
    contactName: l.contact_name || undefined,
    phone: l.phone || undefined,
    email: l.email || undefined,
    address: l.address || undefined,
    taxId: l.tax_id || undefined,
    defaultSplit: l.is_depot
      ? STORE_SPLIT
      : {
          bookstorePct: Number(l.bookstore_pct ?? DEFAULT_BOOKSTORE_SPLIT.bookstorePct),
          nexoPct: Number(l.nexo_pct ?? DEFAULT_BOOKSTORE_SPLIT.nexoPct),
          authorPct: Number(l.author_pct ?? DEFAULT_BOOKSTORE_SPLIT.authorPct),
        },
    active: Boolean(l.active),
  }));

  const balances: StockBalance[] = (balsRes.data || []).map((bal) => ({
    bookId: bal.book_id,
    locationId: bal.location_id,
    quantity: Number(bal.quantity) || 0,
    updatedAt: bal.updated_at,
  }));

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const it of itemsRes.data || []) {
    const list = itemsByOrder.get(it.order_id) || [];
    list.push({
      bookId: it.book_id,
      isbn: it.isbn || '',
      title: it.title,
      author: it.author || '',
      type: it.type || 'NEXO',
      quantity: Number(it.quantity) || 0,
      unitPrice: Number(it.unit_price) || 0,
      subtotal: Number(it.subtotal) || 0,
      bookstoreAmount: Number(it.bookstore_amount) || 0,
      nexoAmount: Number(it.nexo_amount) || 0,
      authorAmount: Number(it.author_amount) || 0,
    });
    itemsByOrder.set(it.order_id, list);
  }

  const orders: Order[] = (ordersRes.data || []).map((o) => ({
    id: o.id,
    number: o.number,
    date: o.created_at,
    channel: o.channel,
    locationId: o.location_id,
    locationName: o.location_name,
    status: o.status,
    split: {
      bookstorePct: Number(o.bookstore_pct),
      nexoPct: Number(o.nexo_pct),
      authorPct: Number(o.author_pct),
    },
    items: itemsByOrder.get(o.id) || [],
    totalUnits: Number(o.total_units) || 0,
    pvpTotal: Number(o.pvp_total) || 0,
    bookstoreTotal: Number(o.bookstore_total) || 0,
    nexoTotal: Number(o.nexo_total) || 0,
    authorTotal: Number(o.author_total) || 0,
    notes: o.notes || undefined,
    externalRef: o.external_ref || undefined,
    createdBy: o.created_by || '',
    updatedAt: o.updated_at,
  }));

  const movements: Movement[] = (movsRes.data || []).map((m) => ({
    id: m.id,
    date: m.created_at,
    bookId: m.book_id,
    isbn: m.isbn || '',
    bookTitle: m.book_title,
    type: m.type,
    quantity: Number(m.quantity) || 0,
    fromLocationId: m.from_location_id || undefined,
    toLocationId: m.to_location_id || undefined,
    channel: m.channel || undefined,
    unitPrice: m.unit_price != null ? Number(m.unit_price) : undefined,
    userEmail: m.user_email || '',
    note: m.note || undefined,
  }));

  const priceHistory: PriceHistoryEntry[] = (phRes.data || []).map((p) => ({
    id: p.id,
    date: p.created_at,
    bookId: p.book_id,
    bookTitle: p.book_title,
    previousPrice: Number(p.previous_price) || 0,
    newPrice: Number(p.new_price) || 0,
    reason: p.reason || undefined,
    userEmail: p.user_email || '',
  }));

  const users: AuthorizedUser[] = (usersRes.data || []).map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    active: Boolean(u.active),
    addedAt: u.added_at,
  }));

  const syncLogs: SyncLog[] = (logsRes.data || []).map((s) => ({
    id: s.id,
    date: s.created_at,
    target: s.target,
    action: s.action,
    status: s.status,
    detail: s.detail || '',
  }));

  const issuedQuotes: IssuedQuote[] = (quotesRes.data || []).map((q) => ({
    id: q.id,
    date: q.created_at,
    tier: q.tier,
    authorName: q.author_name,
    bookTitle: q.book_title || undefined,
    validityDays: Number(q.validity_days) || 20,
    editionItems: Array.isArray(q.edition_items) ? q.edition_items : [],
    printItems: Array.isArray(q.print_items) ? q.print_items : [],
    editionTotal: Number(q.edition_total) || 0,
    notes: q.notes || undefined,
    createdBy: q.created_by || '',
  }));

  return { books, locations, balances, orders, issuedQuotes, movements, priceHistory, users, syncLogs };
}

export async function pushBookToSupabase(book: Book) {
  if (!supabase) return;
  await supabase.from('books').upsert({
    id: book.id,
    isbn: book.isbn || null,
    title: book.title,
    author: book.author,
    type: book.type,
    genre: book.genre,
    price: Math.round(book.price),
    min_stock: book.minStock,
    cover_url: book.coverUrl || null,
    sitiosimple_id: book.sitioSimpleId || null,
    updated_at: book.updatedAt,
    updated_by: book.updatedBy,
  });
}

export async function pushBalanceToSupabase(
  bookId: string,
  locationId: string,
  quantity: number
): Promise<string | null> {
  if (!supabase) return null;
  if (quantity <= 0) {
    const { error } = await supabase
      .from('stock_balances')
      .delete()
      .eq('book_id', bookId)
      .eq('location_id', locationId);
    if (error) console.error('pushBalanceToSupabase delete error:', error.message);
    return error?.message || null;
  }
  const { error } = await supabase.from('stock_balances').upsert({
    book_id: bookId,
    location_id: locationId,
    quantity: Math.round(quantity),
    updated_at: new Date().toISOString(),
  });
  if (error) console.error('pushBalanceToSupabase upsert error:', error.message);
  return error?.message || null;
}

export async function pushMovementToSupabase(mov: Movement): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('movements').insert({
    book_id: mov.bookId,
    isbn: mov.isbn || null,
    book_title: mov.bookTitle,
    type: mov.type,
    quantity: mov.quantity,
    from_location_id: mov.fromLocationId || null,
    to_location_id: mov.toLocationId || null,
    channel: mov.channel || null,
    unit_price: mov.unitPrice ?? null,
    user_email: mov.userEmail,
    note: mov.note || null,
  });
  if (error) {
    console.error('pushMovementToSupabase insert error:', error.message);
    return error.message;
  }
  scheduleSheetsAutoSync();
  return null;
}

let sheetsSyncTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Agrupa múltiples movimientos seguidos (ej. Escaneo Rápido) en una sola llamada
 * a la Edge Function sync-sheets para actualizar la pestaña mensual en vivo sin saturar la API.
 */
export function scheduleSheetsAutoSync() {
  if (!supabase) return;
  if (sheetsSyncTimer) clearTimeout(sheetsSyncTimer);
  sheetsSyncTimer = setTimeout(() => {
    sheetsSyncTimer = null;
    void supabase?.functions.invoke('sync-sheets').catch((err) => {
      console.warn('Auto sync-sheets warning:', err);
    });
  }, 3000);
}

export async function pushQuoteToSupabase(q: IssuedQuote): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('quotes').insert({
    id: q.id,
    tier: q.tier,
    author_name: q.authorName,
    book_title: q.bookTitle || null,
    validity_days: q.validityDays,
    edition_items: q.editionItems,
    print_items: q.printItems,
    edition_total: Math.round(q.editionTotal),
    notes: q.notes || null,
    created_by: q.createdBy,
    created_at: q.date,
  });
  if (error) console.error('pushQuoteToSupabase error:', error.message);
  return error?.message || null;
}

export async function deleteQuoteFromSupabase(id: string): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('quotes').delete().eq('id', id);
  if (error) console.error('deleteQuoteFromSupabase error:', error.message);
  return error?.message || null;
}

export async function pushLocationToSupabase(loc: Location): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('locations').upsert({
    id: loc.id,
    name: loc.name,
    is_depot: loc.isDepot,
    contact_name: loc.contactName || null,
    phone: loc.phone || null,
    email: loc.email || null,
    address: loc.address || null,
    tax_id: loc.taxId || null,
    bookstore_pct: loc.defaultSplit.bookstorePct,
    nexo_pct: loc.defaultSplit.nexoPct,
    author_pct: loc.defaultSplit.authorPct,
    active: loc.active,
  });
  if (error) console.error('pushLocationToSupabase error:', error.message);
  return error?.message || null;
}

export async function pushPriceHistoryToSupabase(ph: PriceHistoryEntry): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('price_history').insert({
    book_id: ph.bookId,
    book_title: ph.bookTitle,
    previous_price: ph.previousPrice,
    new_price: ph.newPrice,
    reason: ph.reason || null,
    user_email: ph.userEmail,
  });
  if (error) console.error('pushPriceHistoryToSupabase error:', error.message);
  return error?.message || null;
}

export async function pushOrderToSupabase(order: Order): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('orders')
    .insert({
      number: order.number,
      channel: order.channel,
      location_id: order.locationId,
      location_name: order.locationName,
      status: order.status,
      bookstore_pct: order.split.bookstorePct,
      nexo_pct: order.split.nexoPct,
      author_pct: order.split.authorPct,
      total_units: order.totalUnits,
      pvp_total: order.pvpTotal,
      bookstore_total: order.bookstoreTotal,
      nexo_total: order.nexoTotal,
      author_total: order.authorTotal,
      notes: order.notes || null,
      external_ref: order.externalRef || null,
      created_by: order.createdBy,
    })
    .select('id')
    .single();

  if (error) {
    console.error('pushOrderToSupabase error:', error.message);
    return error.message;
  }

  if (data?.id && order.items.length > 0) {
    const { error: itemsErr } = await supabase.from('order_items').insert(
      order.items.map((it) => ({
        order_id: data.id,
        book_id: it.bookId,
        isbn: it.isbn || null,
        title: it.title,
        author: it.author,
        type: it.type,
        quantity: it.quantity,
        unit_price: it.unitPrice,
        subtotal: it.subtotal,
        bookstore_amount: it.bookstoreAmount,
        nexo_amount: it.nexoAmount,
        author_amount: it.authorAmount,
      }))
    );
    if (itemsErr) {
      console.error('pushOrderToSupabase items error:', itemsErr.message);
      return itemsErr.message;
    }
  }
  return null;
}

export async function pushAuthorizedUserToSupabase(user: AuthorizedUser): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('authorized_users').upsert(
    {
      email: user.email.toLowerCase(),
      name: user.name,
      role: user.role,
      active: user.active,
    },
    { onConflict: 'email' }
  );
  if (error) console.error('pushAuthorizedUserToSupabase error:', error.message);
  return error?.message || null;
}

export async function deleteBookFromSupabase(bookId: string): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('books').delete().eq('id', bookId);
  if (error) console.error('deleteBookFromSupabase error:', error.message);
  return error?.message || null;
}

export async function deleteLocationFromSupabase(locationId: string): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('locations').delete().eq('id', locationId);
  if (error) console.error('deleteLocationFromSupabase error:', error.message);
  return error?.message || null;
}

export async function deleteOrderFromSupabase(order: Order): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from('orders').delete().eq('number', order.number);
  if (error) console.error('deleteOrderFromSupabase error:', error.message);
  return error?.message || null;
}

export async function updateOrderInSupabase(order: Order): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase
    .from('orders')
    .update({
      status: order.status,
      notes: order.notes || null,
      updated_at: order.updatedAt,
    })
    .eq('number', order.number);
  if (error) console.error('updateOrderInSupabase error:', error.message);
  return error?.message || null;
}
