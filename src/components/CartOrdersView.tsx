import { useCallback, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Printer,
  CheckCircle2,
  Store,
  Building2,
  Search,
  Undo2,
  Barcode,
  X,
} from 'lucide-react';
import { IsbnBarcodeReader } from './IsbnBarcodeReader';
import { useGestionStore } from '../store/useGestionStore';
import type { OrderStatus } from '../types/domain';
import {
  computeSplit,
  DEFAULT_BOOKSTORE_SPLIT,
  formatARS,
  formatAuthorDisplay,
  formatDateShort,
  normalizeIsbn,
  playScanBeep,
  printOrderRemito,
} from '../utils/format';

export function CartOrdersView() {
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const orders = useGestionStore((s) => s.orders);
  const cartChannel = useGestionStore((s) => s.cartChannel);
  const cartLocationId = useGestionStore((s) => s.cartLocationId);
  const cartSplit = useGestionStore((s) => s.cartSplit);
  const cartNotes = useGestionStore((s) => s.cartNotes);
  const cartItems = useGestionStore((s) => s.cartItems);

  const getDepotStock = useGestionStore((s) => s.getDepotStock);
  const setCartChannel = useGestionStore((s) => s.setCartChannel);
  const setCartLocation = useGestionStore((s) => s.setCartLocation);
  const setCartSplit = useGestionStore((s) => s.setCartSplit);
  const setCartNotes = useGestionStore((s) => s.setCartNotes);
  const addToCart = useGestionStore((s) => s.addToCart);
  const updateCartQty = useGestionStore((s) => s.updateCartQty);
  const removeFromCart = useGestionStore((s) => s.removeFromCart);
  const clearCart = useGestionStore((s) => s.clearCart);
  const confirmCartOrder = useGestionStore((s) => s.confirmCartOrder);
  const registerReturnBatch = useGestionStore((s) => s.registerReturnBatch);
  const balances = useGestionStore((s) => s.balances);
  const updateOrderStatus = useGestionStore((s) => s.updateOrderStatus);
  const addLocation = useGestionStore((s) => s.addLocation);

  const [isReturnMode, setIsReturnMode] = useState(false);
  const [returnLocId, setReturnLocId] = useState('');
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [returnNotes, setReturnNotes] = useState('');
  const [quickSearch, setQuickSearch] = useState('');
  const [newLibOpen, setNewLibOpen] = useState(false);
  const [newLibName, setNewLibName] = useState('');
  const [newLibContact, setNewLibContact] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutInput, setCheckoutInput] = useState('');
  const [checkoutFeed, setCheckoutFeed] = useState<
    Array<{ id: string; title: string; isbn: string; ok: boolean; label: string }>
  >([]);
  const showToast = useGestionStore((s) => s.showToast);

  const handleCheckoutScan = useCallback(
    (rawCode: string) => {
      const code = normalizeIsbn(rawCode);
      if (!code) return;
      const found = books.find((b) => b.isbn && normalizeIsbn(b.isbn) === code);
      if (!found) {
        playScanBeep(false);
        showToast(`ISBN ${code} no encontrado en catálogo`, 'warning');
        setCheckoutFeed((prev) =>
          [
            {
              id: `${Date.now()}`,
              title: 'No reconocido',
              isbn: code,
              ok: false,
              label: 'Sin asignar',
            },
            ...prev,
          ].slice(0, 8)
        );
        return;
      }

      playScanBeep(true);
      if (isReturnMode) {
        const targetId = returnLocId || bookstores[0]?.id || '';
        const maxInLib =
          balances.find((b) => b.bookId === found.id && b.locationId === targetId)?.quantity || 0;
        const curQty = returnQtyMap[found.id] || 0;
        if (maxInLib === 0 || curQty >= maxInLib) {
          showToast(`Sin más ejemplares en esa librería (${maxInLib} u.)`, 'warning');
          return;
        }
        setReturnQtyMap((prev) => ({ ...prev, [found.id]: curQty + 1 }));
        setCheckoutFeed((prev) =>
          [
            {
              id: `${Date.now()}`,
              title: found.title,
              isbn: code,
              ok: true,
              label: `Devuelve ${curQty + 1}/${maxInLib}`,
            },
            ...prev,
          ].slice(0, 8)
        );
      } else {
        addToCart(found.id, 1);
        const nowQty = (cartItems.find((ci) => ci.bookId === found.id)?.quantity || 0) + 1;
        setCheckoutFeed((prev) =>
          [
            {
              id: `${Date.now()}`,
              title: found.title,
              isbn: code,
              ok: true,
              label: `+1 (total: ${nowQty})`,
            },
            ...prev,
          ].slice(0, 8)
        );
      }
    },
    [books, isReturnMode, returnLocId, balances, returnQtyMap, addToCart, cartItems, showToast]
  );

  const bookstores = useMemo(() => locations.filter((l) => !l.isDepot && l.active), [locations]);

  const enrichedCart = useMemo(() => {
    return cartItems
      .map((ci) => {
        const book = books.find((b) => b.id === ci.bookId);
        if (!book) return null;
        return {
          ...ci,
          book,
          subtotal: ci.unitPrice * ci.quantity,
          depotStock: getDepotStock(ci.bookId),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cartItems, books, getDepotStock]);

  const totals = useMemo(() => {
    const units = enrichedCart.reduce((s, i) => s + i.quantity, 0);
    const pvp = enrichedCart.reduce((s, i) => s + i.subtotal, 0);
    const split = computeSplit(pvp, cartSplit);
    return { units, pvp, ...split };
  }, [enrichedCart, cartSplit]);

  const quickMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return books
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [books, quickSearch]);

  return (
    <div className="space-y-6">
      {/* Carrito */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="nexo-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Armador de entregas y ventas
                </div>
                <h2 className="font-display text-xl font-bold text-[#0D0D0F] flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5" />
                  Remitos &amp; Pedidos ({totals.units} u.)
                </h2>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutFeed([]);
                    setCheckoutOpen(true);
                  }}
                  className="nexo-btn nexo-btn-yellow px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <Barcode className="w-3.5 h-3.5" />
                  Escaneo Rápido
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsReturnMode(false);
                    setCartChannel('LIBRERIA');
                  }}
                  className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                    !isReturnMode && cartChannel === 'LIBRERIA' ? 'nexo-btn-primary' : 'bg-white'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Librería (30/20/50)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsReturnMode(true);
                    if (!returnLocId && bookstores[0]) setReturnLocId(bookstores[0].id);
                  }}
                  className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                    isReturnMode ? 'nexo-btn-dark' : 'bg-white'
                  }`}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Devolución
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsReturnMode(false);
                    setCartChannel('STORE');
                  }}
                  className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                    !isReturnMode && cartChannel === 'STORE' ? 'nexo-btn-yellow' : 'bg-white'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  Store (50/50)
                </button>
              </div>
            </div>

            {isReturnMode ? (
              <div className="space-y-3">
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                    Librería que devuelve ejemplares a Depósito Nexo
                  </label>
                  <select
                    value={returnLocId || bookstores[0]?.id || ''}
                    onChange={(e) => {
                      setReturnLocId(e.target.value);
                      setReturnQtyMap({});
                    }}
                    className="w-full nexo-input px-3 py-2 text-sm"
                  >
                    {bookstores.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const targetId = returnLocId || bookstores[0]?.id || '';
                  const stockInLib = balances
                    .filter((b) => b.locationId === targetId && b.quantity > 0)
                    .map((b) => ({
                      bal: b,
                      book: books.find((x) => x.id === b.bookId),
                    }))
                    .filter((x): x is { bal: typeof x.bal; book: NonNullable<typeof x.book> } =>
                      Boolean(x.book)
                    );

                  if (stockInLib.length === 0) {
                    return (
                      <div className="p-6 text-center text-xs text-[#5A5A66] rounded-[10px] border-2 border-dashed border-[#0D0D0F]/25 bg-[#F4F1E8]/60">
                        Esta librería no tiene ejemplares registrados en consignación actualmente.
                      </div>
                    );
                  }

                  const returnItems = Object.entries(returnQtyMap)
                    .filter(([, q]) => q > 0)
                    .map(([bookId, quantity]) => ({ bookId, quantity }));
                  const totalReturnUnits = returnItems.reduce((s, i) => s + i.quantity, 0);

                  return (
                    <>
                      <div className="border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden divide-y divide-[#0D0D0F]/10 max-h-72 overflow-y-auto">
                        {stockInLib.map(({ bal, book }) => {
                          const qty = returnQtyMap[book.id] || 0;
                          return (
                            <div
                              key={book.id}
                              className="p-3 bg-white flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-xs text-[#0D0D0F] truncate">
                                  {book.title}
                                </div>
                                <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                                  En librería: <strong>{bal.quantity} u.</strong>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReturnQtyMap((prev) => ({
                                      ...prev,
                                      [book.id]: Math.max(0, qty - 1),
                                    }))
                                  }
                                  className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={bal.quantity}
                                  value={qty}
                                  onChange={(e) =>
                                    setReturnQtyMap((prev) => ({
                                      ...prev,
                                      [book.id]: Math.min(
                                        bal.quantity,
                                        Math.max(0, Number(e.target.value) || 0)
                                      ),
                                    }))
                                  }
                                  className="nexo-input w-14 px-1.5 py-1 text-center font-mono-nexo font-bold text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReturnQtyMap((prev) => ({
                                      ...prev,
                                      [book.id]: Math.min(bal.quantity, qty + 1),
                                    }))
                                  }
                                  className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <input
                        value={returnNotes}
                        onChange={(e) => setReturnNotes(e.target.value)}
                        placeholder="Motivo o nota de la devolución (opcional)..."
                        className="w-full nexo-input px-3 py-2 text-sm"
                      />

                      <button
                        type="button"
                        disabled={totalReturnUnits === 0}
                        onClick={() => {
                          registerReturnBatch({
                            locationId: targetId,
                            items: returnItems,
                            notes: returnNotes,
                          });
                          setReturnQtyMap({});
                          setReturnNotes('');
                        }}
                        className="w-full nexo-btn nexo-btn-primary py-3 px-4 text-sm flex items-center justify-center gap-2"
                      >
                        <Undo2 className="w-4 h-4" />
                        Confirmar devolución ({totalReturnUnits} u. → Depósito Nexo)
                      </button>
                    </>
                  );
                })()}
              </div>
            ) : (
            <>

            {cartChannel === 'LIBRERIA' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-mono-nexo text-[10px] uppercase text-[#5A5A66]">
                      Librería destino
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewLibOpen((v) => !v)}
                      className="font-mono-nexo text-[10px] font-bold text-[#901D78] hover:underline cursor-pointer"
                    >
                      {newLibOpen ? 'Cerrar' : '+ Nueva librería'}
                    </button>
                  </div>
                  <select
                    value={cartLocationId}
                    onChange={(e) => setCartLocation(e.target.value)}
                    className="w-full nexo-input px-3 py-2 text-sm"
                  >
                    {bookstores.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                  {newLibOpen && (
                    <div className="mt-2 p-2.5 rounded-[8px] bg-[#F7EAF4] border-2 border-[#901D78] space-y-2">
                      <input
                        value={newLibName}
                        onChange={(e) => setNewLibName(e.target.value)}
                        placeholder="Nombre de la librería..."
                        className="w-full nexo-input px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={newLibContact}
                        onChange={(e) => setNewLibContact(e.target.value)}
                        placeholder="Contacto / teléfono (opcional)"
                        className="w-full nexo-input px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newLibName.trim()) return;
                          const created = addLocation({
                            name: newLibName.trim(),
                            contactName: newLibContact.trim() || undefined,
                            defaultSplit: DEFAULT_BOOKSTORE_SPLIT,
                          });
                          setCartLocation(created.id);
                          setNewLibName('');
                          setNewLibContact('');
                          setNewLibOpen(false);
                        }}
                        className="w-full nexo-btn nexo-btn-primary py-1.5 text-xs"
                      >
                        Guardar y seleccionar
                      </button>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                      Lib. %
                    </label>
                    <input
                      type="number"
                      value={cartSplit.bookstorePct}
                      onChange={(e) => {
                        const b = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setCartSplit({
                          bookstorePct: b,
                          nexoPct: cartSplit.nexoPct,
                          authorPct: Math.max(0, 100 - b - cartSplit.nexoPct),
                        });
                      }}
                      className="w-full nexo-input px-2 py-2 text-sm font-mono-nexo text-center"
                    />
                  </div>
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                      Nexo %
                    </label>
                    <input
                      type="number"
                      value={cartSplit.nexoPct}
                      onChange={(e) => {
                        const n = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setCartSplit({
                          bookstorePct: cartSplit.bookstorePct,
                          nexoPct: n,
                          authorPct: Math.max(0, 100 - cartSplit.bookstorePct - n),
                        });
                      }}
                      className="w-full nexo-input px-2 py-2 text-sm font-mono-nexo text-center"
                    />
                  </div>
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                      Autor %
                    </label>
                    <input
                      type="number"
                      value={cartSplit.authorPct}
                      readOnly
                      className="w-full nexo-input px-2 py-2 text-sm font-mono-nexo text-center bg-[#F4F1E8]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Buscador rápido para sumar */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#5A5A66] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Buscar título o ISBN para sumar rápido..."
                className="w-full nexo-input pl-9 pr-3 py-2 text-sm"
              />
              {quickMatches.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 nexo-card p-1.5 space-y-1 max-h-60 overflow-y-auto">
                  {quickMatches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        addToCart(b.id, 1);
                        setQuickSearch('');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-[6px] hover:bg-[#F7EAF4] text-left cursor-pointer text-sm"
                    >
                      <span>
                        <strong>{b.title}</strong>{' '}
                        <span className="text-xs text-[#5A5A66]">
                          · {formatAuthorDisplay(b.author, b.type)}
                        </span>
                      </span>
                      <span className="font-mono-nexo text-xs text-[#901D78] font-bold">
                        {formatARS(b.price)} · +
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Items */}
            {enrichedCart.length === 0 ? (
              <div className="p-8 text-center rounded-[10px] border-2 border-dashed border-[#0D0D0F]/25 bg-[#F4F1E8]/60 text-sm text-[#5A5A66]">
                Todavía no hay títulos en el remito. Sumá libros desde <strong>Catálogo</strong>,{' '}
                <strong>Escáner ISBN</strong> o el buscador de arriba.
              </div>
            ) : (
              <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden">
                {enrichedCart.map((item) => (
                  <div
                    key={item.bookId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-[#0D0D0F]">
                        {item.book.title}
                      </div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                        {formatARS(item.unitPrice)} c/u · Depósito actual: {item.depotStock} u.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.bookId, item.quantity - 1)}
                        className="nexo-icon-btn p-1"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono-nexo font-bold text-sm">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.bookId, item.quantity + 1)}
                        className="nexo-icon-btn p-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <div className="w-24 text-right font-display font-bold text-sm">
                        {formatARS(item.subtotal)}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.bookId)}
                        className="p-1.5 text-[#5A5A66] hover:text-[#901D78] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                Notas para el remito
              </label>
              <input
                value={cartNotes}
                onChange={(e) => setCartNotes(e.target.value)}
                placeholder="Ej: Retira comisionista el viernes..."
                className="w-full nexo-input px-3 py-2 text-sm"
              />
            </div>
            </>
            )}
          </div>
        </div>

        {/* Resumen reparto */}
        <div className="lg:col-span-4 space-y-4">
          <div className="nexo-card-dark p-5 space-y-4">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">
                Desglose automático · {cartChannel === 'STORE' ? 'Canal Store' : 'Consignación'}
              </div>
              <div className="font-display text-3xl font-bold text-white mt-1">
                {formatARS(totals.pvp)}
              </div>
              <div className="text-xs text-white/70">{totals.units} ejemplares en el pedido</div>
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-white/75">Librería ({cartSplit.bookstorePct}%)</span>
                <span className="font-mono-nexo font-bold">{formatARS(totals.bookstoreAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/75">Ganancia Nexo ({cartSplit.nexoPct}%)</span>
                <span className="font-mono-nexo font-bold text-[#F5D000]">
                  {formatARS(totals.nexoAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/75">A rendir Autor ({cartSplit.authorPct}%)</span>
                <span className="font-mono-nexo font-bold">{formatARS(totals.authorAmount)}</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={enrichedCart.length === 0}
                onClick={() => confirmCartOrder('CONFIRMADO')}
                className="w-full nexo-btn nexo-btn-yellow py-2.5 px-4 text-sm flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {cartChannel === 'STORE' ? 'Registrar venta Store' : 'Confirmar consignación'}
              </button>
              <button
                type="button"
                disabled={enrichedCart.length === 0}
                onClick={() => confirmCartOrder('BORRADOR')}
                className="w-full nexo-btn bg-white text-[#0D0D0F] py-2 px-4 text-xs"
              >
                Guardar como borrador
              </button>
              {enrichedCart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="w-full text-center text-xs text-white/60 hover:text-white pt-1 cursor-pointer"
                >
                  Vaciar remito
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Historial */}
      <div className="nexo-card overflow-hidden">
        <div className="p-4 border-b-2 border-[#0D0D0F] bg-[#F4F1E8] flex items-center justify-between">
          <h3 className="font-display font-bold text-[#0D0D0F]">Historial de pedidos y remitos</h3>
          <span className="font-mono-nexo text-[11px] text-[#5A5A66]">{orders.length} registrados</span>
        </div>
        {orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A5A66]">
            Todavía no hay pedidos confirmados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#0D0D0F] text-white font-mono-nexo text-[10px] uppercase">
                  <th className="py-2.5 px-3.5">N°</th>
                  <th className="py-2.5 px-3">Canal / Destino</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Fecha / Emitido por</th>
                  <th className="py-2.5 px-3 text-right">PVP</th>
                  <th className="py-2.5 px-3 hidden md:table-cell text-right">Nexo / Autor</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3.5 text-right">Remito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0D0D0F]/10">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#F7EAF4]/40">
                    <td className="py-2.5 px-3.5 font-mono-nexo font-bold text-xs">{ord.number}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-xs text-[#0D0D0F]">{ord.locationName}</div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                        {ord.totalUnits} u. · {ord.split.bookstorePct}/{ord.split.nexoPct}/{ord.split.authorPct}
                      </div>
                      <div className="sm:hidden text-[10px] text-[#5A5A66] mt-0.5">
                        {formatDateShort(ord.date)} · {ord.createdBy || 'Sistema'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 hidden sm:table-cell text-xs text-[#5A5A66]">
                      <div>{formatDateShort(ord.date)}</div>
                      <div className="text-[10px] truncate max-w-[180px]">
                        Emitido por: <strong className="text-[#0D0D0F]">{ord.createdBy || 'Sistema'}</strong>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-display font-bold">
                      {formatARS(ord.pvpTotal)}
                    </td>
                    <td className="py-2.5 px-3 hidden md:table-cell text-right font-mono-nexo text-xs">
                      <span className="text-[#901D78] font-bold">{formatARS(ord.nexoTotal)}</span>
                      <span className="text-[#5A5A66]"> / {formatARS(ord.authorTotal)}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={ord.status}
                        onChange={(e) => updateOrderStatus(ord.id, e.target.value as OrderStatus)}
                        className="nexo-input px-2 py-1 text-[11px] font-mono-nexo font-bold"
                      >
                        <option value="BORRADOR">BORRADOR</option>
                        <option value="CONFIRMADO">CONFIRMADO</option>
                        <option value="DESPACHADO">DESPACHADO</option>
                        <option value="LIQUIDADO">LIQUIDADO</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => printOrderRemito(ord)}
                        className="nexo-icon-btn p-1.5"
                        title="Imprimir / PDF"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Modal Modo Caja (Escaneo continuo) */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0D0F]/75 flex items-center justify-center p-4"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="nexo-card-cream w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b-2 border-[#0D0D0F] bg-[#0D0D0F] text-white flex items-center justify-between gap-2 shrink-0">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000] font-bold">
                  Escaneo Rápido · Continuo
                </div>
                <div className="font-display font-bold text-base">
                  {isReturnMode ? 'Devolución por código de barras' : `Remito activo (${totals.units} u. · ${formatARS(totals.pvp)})`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
                aria-label="Cerrar escaneo rápido"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {/* Lector USB / Manual */}
              <div className="flex gap-2">
                <input
                  autoFocus
                  value={checkoutInput}
                  onChange={(e) => setCheckoutInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCheckoutScan(checkoutInput);
                      setCheckoutInput('');
                    }
                  }}
                  placeholder="Escaneá con lector USB o escribí ISBN..."
                  className="flex-1 nexo-input px-3 py-2 text-sm font-mono-nexo"
                />
                <button
                  type="button"
                  onClick={() => {
                    handleCheckoutScan(checkoutInput);
                    setCheckoutInput('');
                  }}
                  className="nexo-btn nexo-btn-primary px-3.5 py-2 text-xs"
                >
                  +1
                </button>
              </div>

              {/* Cámara en modo ráfaga */}
              <IsbnBarcodeReader
                continuous
                label={isReturnMode ? 'ESCANEAR DEVOLUCIÓN' : 'ESCANEAR REMITO'}
                onDetected={handleCheckoutScan}
              />

              {/* Ticker de últimos escaneos */}
              {checkoutFeed.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="font-mono-nexo text-[10px] uppercase text-[#5A5A66] font-bold">
                    Últimos escaneados
                  </div>
                  {checkoutFeed.map((f) => (
                    <div
                      key={f.id}
                      className={`p-2 rounded-[8px] border text-xs flex items-center justify-between gap-2 ${
                        f.ok
                          ? 'bg-[#F7EAF4] border-[#901D78]'
                          : 'bg-[#F5D000]/25 border-[#0D0D0F]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{f.title}</div>
                        <div className="font-mono-nexo text-[10px] text-[#5A5A66]">{f.isbn}</div>
                      </div>
                      <span className="font-mono-nexo text-[10px] font-bold text-[#901D78] shrink-0">
                        {f.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 border-t-2 border-[#0D0D0F] bg-[#F4F1E8] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="nexo-btn nexo-btn-dark px-5 py-2 text-xs"
              >
                Listo · Ver {isReturnMode ? 'devolución' : 'remito'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
