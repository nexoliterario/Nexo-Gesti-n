import { useMemo, useState } from 'react';
import { Building2, Plus, Undo2, BadgeDollarSign, Download, Users } from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import { DEFAULT_BOOKSTORE_SPLIT, downloadCsv, formatARS } from '../utils/format';

export function LocationsView() {
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const balances = useGestionStore((s) => s.balances);
  const orders = useGestionStore((s) => s.orders);

  const addLocation = useGestionStore((s) => s.addLocation);
  const transferReturnFromLocation = useGestionStore((s) => s.transferReturnFromLocation);
  const liquidateSaleFromLocation = useGestionStore((s) => s.liquidateSaleFromLocation);

  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [selectedLocId, setSelectedLocId] = useState<string>('ALL');

  const bookstores = useMemo(() => locations.filter((l) => !l.isDepot), [locations]);

  const possessionRows = useMemo(() => {
    return balances
      .filter((b) => selectedLocId === 'ALL' || b.locationId === selectedLocId)
      .map((b) => {
        const book = books.find((x) => x.id === b.bookId);
        const loc = locations.find((x) => x.id === b.locationId);
        if (!book || !loc) return null;
        return {
          ...b,
          book,
          location: loc,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.location.name.localeCompare(b.location.name));
  }, [balances, books, locations, selectedLocId]);

  const authorSummary = useMemo(() => {
    const map = new Map<
      string,
      { author: string; unitsStore: number; unitsLib: number; nexoStore: number; nexoLib: number; authorTotal: number }
    >();
    orders
      .filter((o) => o.status === 'LIQUIDADO')
      .forEach((o) => {
        o.items.forEach((it) => {
          const cur = map.get(it.author) || {
            author: it.author,
            unitsStore: 0,
            unitsLib: 0,
            nexoStore: 0,
            nexoLib: 0,
            authorTotal: 0,
          };
          if (o.channel === 'STORE') {
            cur.unitsStore += it.quantity;
            cur.nexoStore += it.nexoAmount;
          } else {
            cur.unitsLib += it.quantity;
            cur.nexoLib += it.nexoAmount;
          }
          cur.authorTotal += it.authorAmount;
          map.set(it.author, cur);
        });
      });
    return Array.from(map.values()).sort((a, b) => b.authorTotal - a.authorTotal);
  }, [orders]);

  const handleAddBookstore = () => {
    if (!newName.trim()) return;
    addLocation({
      name: newName.trim(),
      contactName: newContact.trim() || undefined,
      defaultSplit: DEFAULT_BOOKSTORE_SPLIT,
    });
    setNewName('');
    setNewContact('');
  };

  const handleExportPossessionCsv = () => {
    downloadCsv(
      'nexo-posesion-por-libreria.csv',
      ['ISBN', 'TÍTULO', 'TIPO', 'UBICACIÓN', 'CANTIDAD', 'ÚLTIMO_MOVIMIENTO'],
      possessionRows.map((r) => [
        r.book.isbn,
        r.book.title,
        r.book.type,
        r.location.name,
        r.quantity,
        r.updatedAt,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Alta de librería */}
      <div className="nexo-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
              Posesión por custodio
            </div>
            <h2 className="font-display text-xl font-bold text-[#0D0D0F] flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Librerías y ubicaciones de stock
            </h2>
          </div>
          <button
            type="button"
            onClick={handleExportPossessionCsv}
            className="nexo-btn bg-white px-3 py-2 text-xs inline-flex items-center gap-1.5 self-start"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Posesion_Por_Libreria.csv
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre de la nueva librería..."
            className="sm:col-span-5 nexo-input px-3 py-2 text-sm"
          />
          <input
            value={newContact}
            onChange={(e) => setNewContact(e.target.value)}
            placeholder="Contacto / teléfono (opcional)"
            className="sm:col-span-5 nexo-input px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleAddBookstore}
            className="sm:col-span-2 nexo-btn nexo-btn-primary px-3 py-2 text-xs flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Agregar
          </button>
        </div>

        {/* Filtros */}
        <div className="flex gap-1.5 flex-wrap pt-1">
          <button
            type="button"
            onClick={() => setSelectedLocId('ALL')}
            className={`nexo-btn px-3 py-1.5 text-xs ${
              selectedLocId === 'ALL' ? 'nexo-btn-dark' : 'bg-white'
            }`}
          >
            Todas ({locations.length})
          </button>
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setSelectedLocId(loc.id)}
              className={`nexo-btn px-3 py-1.5 text-xs ${
                selectedLocId === loc.id ? 'nexo-btn-primary' : 'bg-white'
              }`}
            >
              {loc.isDepot ? 'Depósito Nexo' : loc.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tabla de posesión */}
      <div className="nexo-card overflow-hidden">
        {possessionRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A5A66]">
            Todavía no hay ejemplares registrados en esta ubicación. Ingresá stock desde{' '}
            <strong>Escáner ISBN</strong> o confirmá un pedido de consignación.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#0D0D0F] text-white font-mono-nexo text-[10px] uppercase">
                  <th className="py-2.5 px-3.5">Ubicación</th>
                  <th className="py-2.5 px-3">Libro</th>
                  <th className="py-2.5 px-3 text-center">En poder</th>
                  <th className="py-2.5 px-3.5 text-right">Acciones (Librería)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0D0D0F]/10">
                {possessionRows.map((row) => (
                  <tr key={`${row.bookId}-${row.locationId}`} className="hover:bg-[#F7EAF4]/40">
                    <td className="py-2.5 px-3.5">
                      <span
                        className={`inline-block font-mono-nexo text-[10px] font-bold px-2 py-0.5 rounded border border-[#0D0D0F] ${
                          row.location.isDepot
                            ? 'bg-[#F5D000] text-[#0D0D0F]'
                            : 'bg-[#F7EAF4] text-[#901D78]'
                        }`}
                      >
                        {row.location.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-xs text-[#0D0D0F]">{row.book.title}</div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                        {row.book.isbn || 'Sin ISBN'} · {formatARS(row.book.price)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono-nexo font-bold">
                      {row.quantity} u.
                    </td>
                    <td className="py-2.5 px-3.5 text-right">
                      {row.location.isDepot ? (
                        <span className="font-mono-nexo text-[10px] text-[#5A5A66]">
                          Sincronizado con Store
                        </span>
                      ) : (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => liquidateSaleFromLocation(row.bookId, row.locationId, 1)}
                            className="nexo-btn nexo-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            title="Registrar 1 venta (30/20/50)"
                          >
                            <BadgeDollarSign className="w-3.5 h-3.5" />
                            Vendió 1
                          </button>
                          <button
                            type="button"
                            onClick={() => transferReturnFromLocation(row.bookId, row.locationId, 1)}
                            className="nexo-btn bg-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            title="Devolver 1 ejemplar a Depósito Nexo"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            Devolver 1
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Rendición unificada a autores */}
      <div className="nexo-card overflow-hidden">
        <div className="p-4 border-b-2 border-[#0D0D0F] bg-[#F7EAF4] flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-[#0D0D0F] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#901D78]" />
              Rendición a autores (Librerías 50% + Store 50%)
            </h3>
            <p className="text-[11px] text-[#5A5A66]">
              Suma automáticamente todas las ventas en estado <strong>LIQUIDADO</strong> de ambos canales.
            </p>
          </div>
          <span className="font-mono-nexo text-[11px] text-[#901D78] font-bold">
            {bookstores.length} librerías activas
          </span>
        </div>

        {authorSummary.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A5A66]">
            Aún no hay ventas liquidadas para rendir.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#0D0D0F] text-white font-mono-nexo text-[10px] uppercase">
                  <th className="py-2.5 px-3.5">Autor</th>
                  <th className="py-2.5 px-3 text-center">Store (50%)</th>
                  <th className="py-2.5 px-3 text-center">Librerías (20%)</th>
                  <th className="py-2.5 px-3.5 text-right">A rendir Autor (50%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0D0D0F]/10">
                {authorSummary.map((row) => (
                  <tr key={row.author}>
                    <td className="py-2.5 px-3.5 font-bold text-xs">{row.author}</td>
                    <td className="py-2.5 px-3 text-center font-mono-nexo text-xs">
                      {row.unitsStore} u. · {formatARS(row.nexoStore)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono-nexo text-xs">
                      {row.unitsLib} u. · {formatARS(row.nexoLib)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-display font-bold text-[#901D78]">
                      {formatARS(row.authorTotal)}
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
