import { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import type { OrderStatus } from '../types/domain';
import {
  computeSplit,
  DEFAULT_BOOKSTORE_SPLIT,
  formatARS,
  formatAuthorDisplay,
  formatDateShort,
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
  const updateOrderStatus = useGestionStore((s) => s.updateOrderStatus);
  const addLocation = useGestionStore((s) => s.addLocation);

  const [quickSearch, setQuickSearch] = useState('');
  const [newLibOpen, setNewLibOpen] = useState(false);
  const [newLibName, setNewLibName] = useState('');
  const [newLibContact, setNewLibContact] = useState('');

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
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCartChannel('LIBRERIA')}
                  className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                    cartChannel === 'LIBRERIA' ? 'nexo-btn-primary' : 'bg-white'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Librería (30/20/50)
                </button>
                <button
                  type="button"
                  onClick={() => setCartChannel('STORE')}
                  className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                    cartChannel === 'STORE' ? 'nexo-btn-yellow' : 'bg-white'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  Store (50/50)
                </button>
              </div>
            </div>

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
    </div>
  );
}
