import { useMemo, useState } from 'react';
import { BadgeDollarSign, Building2, Store, CheckCircle2, Users } from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import { DEPOT_LOCATION_ID } from '../data/seedBooks';
import type { SaleChannel } from '../types/domain';
import {
  DEFAULT_BOOKSTORE_SPLIT,
  STORE_SPLIT,
  computeSplit,
  formatARS,
  formatAuthorDisplay,
  formatDateShort,
} from '../utils/format';

export function SalesView() {
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const balances = useGestionStore((s) => s.balances);
  const orders = useGestionStore((s) => s.orders);
  const registerSalesReport = useGestionStore((s) => s.registerSalesReport);

  const bookstores = useMemo(() => locations.filter((l) => !l.isDepot && l.active), [locations]);

  const [channel, setChannel] = useState<SaleChannel>('LIBRERIA');
  const [selectedLocId, setSelectedLocId] = useState<string>(bookstores[0]?.id || '');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [soldQtyMap, setSoldQtyMap] = useState<Record<string, number>>({});

  const activeLocId = channel === 'STORE' ? DEPOT_LOCATION_ID : selectedLocId || bookstores[0]?.id || '';
  const activeLoc = locations.find((l) => l.id === activeLocId);
  const split = channel === 'STORE' ? STORE_SPLIT : activeLoc?.defaultSplit || DEFAULT_BOOKSTORE_SPLIT;

  const availableRows = useMemo(() => {
    return books
      .map((book) => ({
        book,
        stock:
          balances.find((b) => b.bookId === book.id && b.locationId === activeLocId)?.quantity || 0,
      }))
      .sort((a, b) => b.stock - a.stock || a.book.title.localeCompare(b.book.title));
  }, [books, balances, activeLocId]);

  const selectedItems = useMemo(() => {
    return Object.entries(soldQtyMap)
      .filter(([, qty]) => qty > 0)
      .map(([bookId, quantity]) => {
        const book = books.find((b) => b.id === bookId);
        if (!book) return null;
        const subtotal = book.price * quantity;
        const splitAmounts = computeSplit(subtotal, split);
        return { book, quantity, subtotal, ...splitAmounts };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [soldQtyMap, books, split]);

  const totals = useMemo(() => {
    const units = selectedItems.reduce((s, i) => s + i.quantity, 0);
    const pvp = selectedItems.reduce((s, i) => s + i.subtotal, 0);
    const bookstore = selectedItems.reduce((s, i) => s + i.bookstoreAmount, 0);
    const nexo = selectedItems.reduce((s, i) => s + i.nexoAmount, 0);
    const author = selectedItems.reduce((s, i) => s + i.authorAmount, 0);
    const toReceive = pvp - bookstore; // 70% en librerías (20% Nexo + 50% Autor), 100% en Store
    return { units, pvp, bookstore, nexo, author, toReceive };
  }, [selectedItems]);

  const authorBreakdown = useMemo(() => {
    const map = new Map<string, { author: string; units: number; amount: number }>();
    for (const item of selectedItems) {
      const label = formatAuthorDisplay(item.book.author, item.book.type);
      const cur = map.get(label) || { author: label, units: 0, amount: 0 };
      cur.units += item.quantity;
      cur.amount += item.authorAmount;
      map.set(label, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [selectedItems]);

  const recentSales = useMemo(
    () => orders.filter((o) => o.status === 'LIQUIDADO').slice(0, 15),
    [orders]
  );

  const setQty = (bookId: string, qty: number) => {
    setSoldQtyMap((prev) => ({
      ...prev,
      [bookId]: Math.max(0, Math.round(qty) || 0),
    }));
  };

  const handleSubmit = () => {
    if (selectedItems.length === 0 || !activeLocId) return;
    registerSalesReport({
      channel,
      locationId: activeLocId,
      paymentDate,
      items: selectedItems.map((i) => ({ bookId: i.book.id, quantity: i.quantity })),
      notes,
    });
    setSoldQtyMap({});
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="nexo-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Descuento automático de stock + Rendición
                </div>
                <h2 className="font-display text-xl font-bold text-[#0D0D0F] flex items-center gap-2">
                  <BadgeDollarSign className="w-5 h-5" />
                  Reportes de ventas
                </h2>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setChannel('LIBRERIA');
                    setSoldQtyMap({});
                  }}
                  className={`nexo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1.5 ${
                    channel === 'LIBRERIA' ? 'nexo-btn-primary' : 'bg-white'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Librería (30/20/50)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('STORE');
                    setSoldQtyMap({});
                  }}
                  className={`nexo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1.5 ${
                    channel === 'STORE' ? 'nexo-btn-yellow' : 'bg-white'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  Store (50/50)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {channel === 'LIBRERIA' ? (
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                    Librería que reporta venta
                  </label>
                  <select
                    value={activeLocId}
                    onChange={(e) => {
                      setSelectedLocId(e.target.value);
                      setSoldQtyMap({});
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
              ) : (
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                    Origen
                  </label>
                  <div className="nexo-input px-3 py-2 text-sm font-bold bg-[#F4F1E8]">
                    nexoliterario.store (Depósito Nexo)
                  </div>
                </div>
              )}

              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Fecha en que se recibió el pago
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full nexo-input px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Lista de títulos para cargar ventas */}
            <div className="border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-[380px] overflow-y-auto divide-y divide-[#0D0D0F]/10">
              {availableRows.map(({ book, stock }) => {
                const qty = soldQtyMap[book.id] || 0;
                return (
                  <div
                    key={book.id}
                    className={`p-2.5 flex items-center justify-between gap-2 ${
                      qty > 0 ? 'bg-[#F7EAF4]' : stock > 0 ? 'bg-white' : 'bg-[#F4F1E8]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#0D0D0F] truncate">{book.title}</div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66] truncate">
                        {formatAuthorDisplay(book.author, book.type)} · {formatARS(book.price)} ·{' '}
                        <strong className={stock > 0 ? 'text-[#901D78]' : 'text-[#5A5A66]'}>
                          En stock: {stock} u.
                        </strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty(book.id, qty - 1)}
                        className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={qty}
                        onChange={(e) => setQty(book.id, Number(e.target.value))}
                        className="nexo-input w-14 px-1.5 py-1 text-center font-mono-nexo font-bold text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setQty(book.id, qty + 1)}
                        className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                Notas / comprobante de pago (opcional)
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej: Transferencia recibida #..."
                className="w-full nexo-input px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Resumen en vivo */}
        <div className="lg:col-span-4 space-y-4">
          <div className="nexo-card-dark p-5 space-y-4">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">
                Desglose del reporte
              </div>
              <div className="font-display text-3xl font-bold text-white mt-1">
                {formatARS(totals.toReceive)}
              </div>
              <div className="text-xs text-white/75">
                A recibir ({100 - split.bookstorePct}% de {formatARS(totals.pvp)} · {totals.units} u.)
              </div>
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3 text-xs">
              <div className="flex justify-between">
                <span className="text-white/70">PVP total vendido</span>
                <span className="font-mono-nexo font-bold">{formatARS(totals.pvp)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/70">Comisión librería ({split.bookstorePct}%)</span>
                <span className="font-mono-nexo font-bold">− {formatARS(totals.bookstore)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-white/10">
                <span className="text-white/80">Ganancia neta Nexo ({split.nexoPct}%)</span>
                <span className="font-mono-nexo font-bold text-[#F5D000]">
                  {formatARS(totals.nexo)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/80">Total a rendir Autores ({split.authorPct}%)</span>
                <span className="font-mono-nexo font-bold">{formatARS(totals.author)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={handleSubmit}
              className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              Registrar venta y descontar stock
            </button>
          </div>

          {authorBreakdown.length > 0 && (
            <div className="nexo-card p-4 space-y-2">
              <h3 className="font-display font-bold text-xs uppercase text-[#901D78] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                A rendir por autor (50%)
              </h3>
              <div className="space-y-1.5 text-xs">
                {authorBreakdown.map((a) => (
                  <div key={a.author} className="flex justify-between gap-2 py-1 border-b border-[#0D0D0F]/10 last:border-none">
                    <span className="truncate font-medium">
                      {a.author} ({a.units} u.)
                    </span>
                    <span className="font-mono-nexo font-bold text-[#901D78]">
                      {formatARS(a.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Últimos reportes */}
      <div className="nexo-card overflow-hidden">
        <div className="p-4 border-b-2 border-[#0D0D0F] bg-[#F4F1E8] flex items-center justify-between">
          <h3 className="font-display font-bold text-[#0D0D0F]">Últimos reportes de venta registrados</h3>
          <span className="font-mono-nexo text-[11px] text-[#5A5A66]">{recentSales.length} mostrados</span>
        </div>
        {recentSales.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#5A5A66]">
            Todavía no hay reportes de venta cargados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#0D0D0F] text-white font-mono-nexo text-[10px] uppercase">
                  <th className="py-2.5 px-3.5">N° / Fecha pago</th>
                  <th className="py-2.5 px-3">Librería / Store</th>
                  <th className="py-2.5 px-3 text-right">PVP</th>
                  <th className="py-2.5 px-3 text-right">Recibido</th>
                  <th className="py-2.5 px-3 text-right hidden sm:table-cell">Nexo / Autor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0D0D0F]/10">
                {recentSales.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-2.5 px-3.5">
                      <div className="font-mono-nexo font-bold text-xs">{ord.number}</div>
                      <div className="text-[10px] text-[#5A5A66]">{formatDateShort(ord.date)}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-xs">{ord.locationName}</div>
                      <div className="text-[10px] text-[#5A5A66]">{ord.totalUnits} u.</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-nexo text-xs">
                      {formatARS(ord.pvpTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-display font-bold text-sm">
                      {formatARS(ord.pvpTotal - ord.bookstoreTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right hidden sm:table-cell font-mono-nexo text-xs">
                      <span className="text-[#901D78] font-bold">{formatARS(ord.nexoTotal)}</span> /{' '}
                      {formatARS(ord.authorTotal)}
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
