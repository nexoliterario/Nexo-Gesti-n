import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ShoppingCart,
  Percent,
  Barcode,
  MapPin,
  Download,
  Edit3,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import type { Book, BookType } from '../types/domain';
import { downloadCsv, formatARS, formatAuthorDisplay } from '../utils/format';

export function CatalogView() {
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const balances = useGestionStore((s) => s.balances);
  const currentUser = useGestionStore((s) => s.currentUser);
  const getDepotStock = useGestionStore((s) => s.getDepotStock);
  const getConsignedStock = useGestionStore((s) => s.getConsignedStock);
  const addToCart = useGestionStore((s) => s.addToCart);
  const updateBookPrice = useGestionStore((s) => s.updateBookPrice);
  const assignBookIsbn = useGestionStore((s) => s.assignBookIsbn);
  const bulkUpdatePrices = useGestionStore((s) => s.bulkUpdatePrices);
  const upsertBook = useGestionStore((s) => s.upsertBook);
  const setLocationStockExact = useGestionStore((s) => s.setLocationStockExact);

  const isAdmin = currentUser?.role === 'admin';

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | BookType>('ALL');
  const [onlyMissingIsbn, setOnlyMissingIsbn] = useState(false);
  const [sortBy, setSortBy] = useState<'title' | 'price' | 'stock'>('title');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (field: 'title' | 'price' | 'stock') => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'title' ? 'asc' : 'desc');
    }
  };

  // Modals
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPercent, setBulkPercent] = useState('10');
  const [bulkType, setBulkType] = useState<'ALL' | BookType>('ALL');
  const [bulkRound, setBulkRound] = useState('500');

  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [onlyWithStock, setOnlyWithStock] = useState(false);
  const [editBook, setEditBook] = useState<Partial<Book> | null>(null);
  const [editPriceId, setEditPriceId] = useState<string | null>(null);
  const [editPriceVal, setEditPriceVal] = useState('');
  const [editIsbnId, setEditIsbnId] = useState<string | null>(null);
  const [editIsbnVal, setEditIsbnVal] = useState('');

  // Cerrar modales con tecla Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailBook(null);
        setBulkOpen(false);
        setEditBook(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = books.filter((b) => {
      if (typeFilter !== 'ALL' && b.type !== typeFilter) return false;
      if (onlyMissingIsbn && b.isbn.trim().length > 0) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.genre.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      if (sortBy === 'price') return (a.price - b.price) * mult;
      if (sortBy === 'stock') return (getDepotStock(a.id) - getDepotStock(b.id)) * mult;
      return a.title.localeCompare(b.title) * mult;
    });
  }, [books, query, typeFilter, onlyMissingIsbn, sortBy, sortDir, getDepotStock, balances]);

  const stats = useMemo(() => {
    const nexoCount = books.filter((b) => b.type === 'NEXO').length;
    const distCount = books.length - nexoCount;
    const missingIsbn = books.filter((b) => !b.isbn).length;
    const totalDepot = books.reduce((s, b) => s + getDepotStock(b.id), 0);
    const totalConsigned = books.reduce((s, b) => s + getConsignedStock(b.id), 0);
    return { nexoCount, distCount, missingIsbn, totalDepot, totalConsigned };
  }, [books, balances, getDepotStock, getConsignedStock]);

  const handleExportCsv = () => {
    downloadCsv(
      'nexo-inventario.csv',
      ['ISBN', 'TÍTULO', 'AUTOR', 'TIPO', 'GENERO', 'PRECIO', 'STOCK_NEXO', 'EN_CONSIGNACIÓN', 'STOCK_TOTAL'],
      books.map((b) => {
        const depot = getDepotStock(b.id);
        const cons = getConsignedStock(b.id);
        return [b.isbn, b.title, b.author, b.type, b.genre, b.price, depot, cons, depot + cons];
      })
    );
  };

  const handleBulkApply = () => {
    const pct = Number(bulkPercent);
    const roundTo = Number(bulkRound) || 1;
    if (!Number.isFinite(pct) || pct === 0) return;
    bulkUpdatePrices(pct, bulkType, roundTo);
    setBulkOpen(false);
  };

  const handleSaveNewOrEditBook = () => {
    if (!editBook?.title?.trim()) return;
    upsertBook({
      id: editBook.id,
      isbn: editBook.isbn || '',
      title: editBook.title.trim(),
      author: editBook.author?.trim() || 'Nexo Editorial',
      type: editBook.type || 'NEXO',
      genre: editBook.genre?.trim() || 'Narrativa',
      price: Math.max(0, Number(editBook.price) || 0),
      minStock: Math.max(0, Number(editBook.minStock) || 3),
      coverUrl: editBook.coverUrl,
      sitioSimpleId: editBook.sitioSimpleId,
    });
    setEditBook(null);
  };

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="nexo-card p-3.5">
          <div className="font-mono-nexo text-[10px] uppercase text-[#5A5A66]">Títulos en catálogo</div>
          <div className="font-display text-2xl font-bold text-[#0D0D0F] mt-0.5">{books.length}</div>
          <div className="text-[11px] text-[#5A5A66] mt-0.5">
            {stats.nexoCount} Nexo · {stats.distCount} Distribución
          </div>
        </div>
        <div className="nexo-card p-3.5">
          <div className="font-mono-nexo text-[10px] uppercase text-[#5A5A66]">Stock Depósito (Store)</div>
          <div className="font-display text-2xl font-bold text-[#901D78] mt-0.5">{stats.totalDepot}</div>
          <div className="text-[11px] text-[#5A5A66] mt-0.5">Disponible para nexoliterario.store</div>
        </div>
        <div className="nexo-card p-3.5">
          <div className="font-mono-nexo text-[10px] uppercase text-[#5A5A66]">En consignación</div>
          <div className="font-display text-2xl font-bold text-[#0D0D0F] mt-0.5">{stats.totalConsigned}</div>
          <div className="text-[11px] text-[#5A5A66] mt-0.5">Repartido en librerías</div>
        </div>
        <div className="nexo-card-dark p-3.5">
          <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">ISBN pendientes</div>
          <div className="font-display text-2xl font-bold text-white mt-0.5">{stats.missingIsbn}</div>
          <div className="text-[11px] text-white/70 mt-0.5">Cargar para sync con SKU Store</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="nexo-card p-3.5 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5A5A66] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título, autor, género o ISBN..."
              className="w-full nexo-input pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {(['ALL', 'NEXO', 'SOLO DISTRIBUCION'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`nexo-btn px-3 py-1.5 text-xs ${
                  typeFilter === t ? 'nexo-btn-primary' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                {t === 'ALL' ? 'Todos' : t === 'NEXO' ? 'Nexo' : 'Distribución'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOnlyMissingIsbn((v) => !v)}
              className={`nexo-btn px-3 py-1.5 text-xs flex items-center gap-1 ${
                onlyMissingIsbn ? 'nexo-btn-yellow' : 'bg-white text-[#0D0D0F]'
              }`}
            >
              <Barcode className="w-3.5 h-3.5" />
              Sin ISBN
            </button>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="nexo-btn nexo-btn-yellow px-3 py-2 text-xs flex items-center gap-1.5"
            >
              <Percent className="w-3.5 h-3.5" />
              Ajuste masivo
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="nexo-btn bg-white text-[#0D0D0F] px-3 py-2 text-xs flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() =>
                setEditBook({ title: '', author: '', type: 'NEXO', genre: '', price: 0, isbn: '', minStock: 3 })
              }
              className="nexo-btn nexo-btn-primary px-3 py-2 text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo libro
            </button>
          )}
        </div>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filteredBooks.map((book) => {
          const depot = getDepotStock(book.id);
          const consigned = getConsignedStock(book.id);
          const lowStock = depot > 0 && depot <= book.minStock;
          return (
            <div key={book.id} className="nexo-card p-3.5 space-y-3">
              <div className="flex items-start gap-3">
                {book.coverUrl ? (
                  <img
                    src={book.coverUrl}
                    alt={book.title}
                    className="w-12 h-16 rounded-[6px] border-2 border-[#0D0D0F] object-cover shrink-0 bg-[#EAE5D7]"
                  />
                ) : (
                  <div className="w-12 h-16 rounded-[6px] border-2 border-[#0D0D0F] bg-[#EAE5D7] flex items-center justify-center shrink-0 font-display text-xs font-bold text-[#5A5A66]">
                    {book.title.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-[#0D0D0F] leading-snug">
                      {book.title}
                    </h3>
                    <span
                      className={`shrink-0 inline-block font-mono-nexo text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border border-[#0D0D0F] ${
                        book.type === 'NEXO'
                          ? 'bg-[#901D78] text-white'
                          : 'bg-[#F5D000] text-[#0D0D0F]'
                      }`}
                    >
                      {book.type === 'NEXO' ? 'NEXO' : 'DIST.'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5A5A66] truncate mt-0.5">
                    {formatAuthorDisplay(book.author, book.type)} · {book.genre || 'Sin género'}
                  </div>

                  {/* ISBN editable en móvil */}
                  <div className="mt-2">
                    {editIsbnId === book.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          autoFocus
                          value={editIsbnVal}
                          onChange={(e) => setEditIsbnVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              assignBookIsbn(book.id, editIsbnVal);
                              setEditIsbnId(null);
                            } else if (e.key === 'Escape') {
                              setEditIsbnId(null);
                            }
                          }}
                          placeholder="978..."
                          className="nexo-input px-2 py-1 text-xs font-mono-nexo flex-1 min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            assignBookIsbn(book.id, editIsbnVal);
                            setEditIsbnId(null);
                          }}
                          className="nexo-btn nexo-btn-primary px-2 py-1 text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditIsbnId(book.id);
                          setEditIsbnVal(book.isbn);
                        }}
                        className={`font-mono-nexo text-[10px] px-2 py-1 rounded border cursor-pointer inline-flex items-center gap-1 ${
                          book.isbn
                            ? 'border-[#0D0D0F]/25 bg-[#F4F1E8] text-[#0D0D0F]'
                            : 'border-dashed border-[#901D78] bg-[#F7EAF4] text-[#901D78]'
                        }`}
                      >
                        <Barcode className="w-3 h-3" />
                        {book.isbn || 'Asignar ISBN / SKU'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Precio + Stock + Acciones grandes */}
              <div className="pt-2.5 border-t border-[#0D0D0F]/10 flex items-center justify-between gap-2">
                <div>
                  {editPriceId === book.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        type="number"
                        value={editPriceVal}
                        onChange={(e) => setEditPriceVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            updateBookPrice(book.id, Number(editPriceVal));
                            setEditPriceId(null);
                          } else if (e.key === 'Escape') {
                            setEditPriceId(null);
                          }
                        }}
                        className="nexo-input px-2 py-1 text-xs font-mono-nexo w-24"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateBookPrice(book.id, Number(editPriceVal));
                          setEditPriceId(null);
                        }}
                        className="nexo-btn nexo-btn-primary px-2 py-1 text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => {
                        setEditPriceId(book.id);
                        setEditPriceVal(String(book.price));
                      }}
                      className={`font-display font-bold text-base leading-none ${
                        book.price === 0 ? 'text-[#901D78]' : 'text-[#0D0D0F]'
                      }`}
                    >
                      {book.price > 0 ? formatARS(book.price) : 'Sin precio'}
                    </button>
                  )}
                  <div className="font-mono-nexo text-[10px] text-[#5A5A66] mt-1 flex items-center gap-1">
                    <span>Depósito:</span>
                    <strong className={lowStock ? 'text-[#901D78]' : 'text-[#0D0D0F]'}>{depot}</strong>
                    <span>· Consig:</span>
                    <strong>{consigned}</strong>
                    {lowStock && <AlertTriangle className="w-3 h-3 text-[#901D78]" />}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailBook(book)}
                    className="nexo-icon-btn p-2"
                    title="Ver ubicación y ajustar stock"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditBook(book)}
                      className="nexo-icon-btn p-2"
                      title="Editar ficha"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => addToCart(book.id, 1)}
                    className="nexo-btn nexo-btn-primary px-3 py-2 text-xs inline-flex items-center gap-1"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    +1
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {filteredBooks.length === 0 && (
          <div className="nexo-card p-6 text-center text-sm text-[#5A5A66]">
            No encontramos libros con ese filtro.
          </div>
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block nexo-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0D0D0F] text-white font-mono-nexo text-[10px] uppercase tracking-wider">
                <th className="py-3 px-3.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('title')}
                    className="inline-flex items-center gap-1 hover:text-[#F5D000] cursor-pointer uppercase"
                  >
                    Libro / Autor {sortBy === 'title' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="py-3 px-3 hidden md:table-cell">ISBN / SKU</th>
                <th className="py-3 px-3 hidden sm:table-cell">Tipo</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-[#F5D000] cursor-pointer uppercase ml-auto"
                  >
                    Precio PVP {sortBy === 'price' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="py-3 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => toggleSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-[#F5D000] cursor-pointer uppercase mx-auto"
                  >
                    Nexo / Consig. {sortBy === 'stock' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="py-3 px-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0D0D0F]/10 text-sm">
              {filteredBooks.map((book) => {
                const depot = getDepotStock(book.id);
                const consigned = getConsignedStock(book.id);
                const lowStock = depot > 0 && depot <= book.minStock;
                return (
                  <tr key={book.id} className="hover:bg-[#F7EAF4]/45 transition-colors">
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2.5">
                        {book.coverUrl ? (
                          <img
                            src={book.coverUrl}
                            alt={book.title}
                            className="w-8 h-11 rounded-[4px] border border-[#0D0D0F] object-cover shrink-0 bg-[#EAE5D7]"
                          />
                        ) : (
                          <div className="w-8 h-11 rounded-[4px] border border-[#0D0D0F] bg-[#EAE5D7] flex items-center justify-center shrink-0 font-display text-[10px] font-bold text-[#5A5A66]">
                            {book.title.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-display font-bold text-[#0D0D0F] leading-snug">
                            {book.title}
                          </div>
                          <div className="text-[11px] text-[#5A5A66] truncate">
                            {formatAuthorDisplay(book.author, book.type)} · {book.genre || 'Sin género'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 hidden md:table-cell">
                      {editIsbnId === book.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            autoFocus
                            value={editIsbnVal}
                            onChange={(e) => setEditIsbnVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                assignBookIsbn(book.id, editIsbnVal);
                                setEditIsbnId(null);
                              } else if (e.key === 'Escape') {
                                setEditIsbnId(null);
                              }
                            }}
                            placeholder="978..."
                            className="nexo-input px-2 py-1 text-xs font-mono-nexo w-32"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              assignBookIsbn(book.id, editIsbnVal);
                              setEditIsbnId(null);
                            }}
                            className="p-1 text-[#901D78] cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditIsbnId(book.id);
                            setEditIsbnVal(book.isbn);
                          }}
                          className={`font-mono-nexo text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                            book.isbn
                              ? 'border-[#0D0D0F]/20 bg-[#F4F1E8] text-[#0D0D0F]'
                              : 'border-dashed border-[#901D78] bg-[#F7EAF4] text-[#901D78]'
                          }`}
                        >
                          {book.isbn || '+ Asignar ISBN'}
                        </button>
                      )}
                    </td>

                    <td className="py-2.5 px-3 hidden sm:table-cell">
                      <span
                        className={`inline-block font-mono-nexo text-[9px] uppercase font-bold px-2 py-0.5 rounded border border-[#0D0D0F] ${
                          book.type === 'NEXO'
                            ? 'bg-[#901D78] text-white'
                            : 'bg-[#F5D000] text-[#0D0D0F]'
                        }`}
                      >
                        {book.type === 'NEXO' ? 'NEXO' : 'DISTRIB.'}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      {editPriceId === book.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            autoFocus
                            type="number"
                            value={editPriceVal}
                            onChange={(e) => setEditPriceVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                updateBookPrice(book.id, Number(editPriceVal));
                                setEditPriceId(null);
                              } else if (e.key === 'Escape') {
                                setEditPriceId(null);
                              }
                            }}
                            className="nexo-input px-2 py-1 text-xs font-mono-nexo w-24 text-right"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              updateBookPrice(book.id, Number(editPriceVal));
                              setEditPriceId(null);
                            }}
                            className="p-1 text-[#901D78] cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => {
                            setEditPriceId(book.id);
                            setEditPriceVal(String(book.price));
                          }}
                          className={`font-display font-bold text-sm ${
                            isAdmin ? 'hover:text-[#901D78] underline decoration-dotted cursor-pointer' : ''
                          } ${book.price === 0 ? 'text-[#901D78]' : 'text-[#0D0D0F]'}`}
                        >
                          {book.price > 0 ? formatARS(book.price) : 'Sin precio'}
                        </button>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => setDetailBook(book)}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] border border-[#0D0D0F]/20 bg-[#F4F1E8] hover:border-[#901D78] cursor-pointer font-mono-nexo text-[11px]"
                        title="Ver posesión por librería"
                      >
                        <span className={`font-bold ${lowStock ? 'text-[#901D78]' : 'text-[#0D0D0F]'}`}>
                          {depot}
                        </span>
                        <span className="text-[#5A5A66]">/</span>
                        <span className="text-[#5A5A66]">{consigned}</span>
                        {lowStock && <AlertTriangle className="w-3 h-3 text-[#901D78]" />}
                      </button>
                    </td>

                    <td className="py-2.5 px-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailBook(book)}
                          className="nexo-icon-btn p-1.5"
                          title="Ver ubicación y ajustar stock"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setEditBook(book)}
                            className="nexo-icon-btn p-1.5"
                            title="Editar ficha"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addToCart(book.id, 1)}
                          className="nexo-btn nexo-btn-primary px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                          title="Sumar a remito / pedido"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">+1</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filteredBooks.length === 0 && (
          <div className="p-8 text-center text-sm text-[#5A5A66]">
            No encontramos libros con ese filtro.
          </div>
        )}
      </div>

      {/* Modal: Posesión por libro */}
      {detailBook && (() => {
        const depotLocs = locations
          .filter((l) => l.isDepot)
          .map((loc) => ({
            loc,
            qty:
              balances.find((b) => b.bookId === detailBook.id && b.locationId === loc.id)
                ?.quantity || 0,
          }))
          .sort((a, b) => a.loc.name.localeCompare(b.loc.name));
        const depotQty = depotLocs.reduce((s, x) => s + x.qty, 0);
        const bookstoreItems = locations
          .filter((l) => !l.isDepot)
          .map((loc) => ({
            loc,
            qty:
              balances.find((b) => b.bookId === detailBook.id && b.locationId === loc.id)
                ?.quantity || 0,
          }))
          .sort((a, b) => b.qty - a.qty || a.loc.name.localeCompare(b.loc.name));
        const consignedTotal = bookstoreItems.reduce((s, x) => s + x.qty, 0);
        const visibleStores = onlyWithStock
          ? bookstoreItems.filter((x) => x.qty > 0)
          : bookstoreItems;

        return (
          <div
            className="fixed inset-0 z-50 bg-[#0D0D0F]/65 flex items-center justify-center p-4"
            onClick={() => setDetailBook(null)}
          >
            <div
              className="nexo-card-cream w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header fijo */}
              <div className="p-4 sm:p-5 border-b-2 border-[#0D0D0F] bg-[#F4F1E8] flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-start gap-3 min-w-0">
                  {detailBook.coverUrl ? (
                    <img
                      src={detailBook.coverUrl}
                      alt={detailBook.title}
                      className="w-10 h-14 rounded-[6px] border-2 border-[#0D0D0F] object-cover shrink-0 bg-[#EAE5D7]"
                    />
                  ) : (
                    <div className="w-10 h-14 rounded-[6px] border-2 border-[#0D0D0F] bg-[#EAE5D7] flex items-center justify-center shrink-0 font-display text-xs font-bold text-[#5A5A66]">
                      {detailBook.title.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                      Posesión actual del ejemplar
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#0D0D0F] leading-snug truncate">
                      {detailBook.title}
                    </h3>
                    <p className="text-xs text-[#5A5A66] truncate">
                      {formatAuthorDisplay(detailBook.author, detailBook.type)} · ISBN:{' '}
                      {detailBook.isbn || 'Sin asignar'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailBook(null)}
                  className="nexo-icon-btn p-1.5 shrink-0"
                  aria-label="Cerrar ventana"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Resumen KPI */}
              <div className="p-4 border-b border-[#0D0D0F]/15 bg-white space-y-3 shrink-0">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-[8px] bg-[#F4F1E8] border border-[#0D0D0F]/20">
                    <div className="font-mono-nexo text-[9px] uppercase text-[#5A5A66]">Depósito Nexo</div>
                    <div className="font-display text-lg font-bold text-[#901D78]">{depotQty}</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-[#F4F1E8] border border-[#0D0D0F]/20">
                    <div className="font-mono-nexo text-[9px] uppercase text-[#5A5A66]">Consignación</div>
                    <div className="font-display text-lg font-bold text-[#0D0D0F]">{consignedTotal}</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-[#0D0D0F] text-white border border-[#0D0D0F]">
                    <div className="font-mono-nexo text-[9px] uppercase text-[#F5D000]">Total</div>
                    <div className="font-display text-lg font-bold">{depotQty + consignedTotal}</div>
                  </div>
                </div>

                {/* Sub-depósitos Nexo (JULI, OFICINA, FER, LIAMARU) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {depotLocs.map(({ loc, qty }) => (
                    <div
                      key={loc.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F5D000]/25 border-2 border-[#0D0D0F]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0D0D0F] truncate">{loc.name}</div>
                        <div className="font-mono-nexo text-[9px] text-[#5A5A66]">Depósito Nexo (Store)</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setLocationStockExact(detailBook.id, loc.id, Math.max(0, qty - 1))
                          }
                          className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={qty}
                          onChange={(e) =>
                            setLocationStockExact(
                              detailBook.id,
                              loc.id,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="nexo-input w-14 px-1.5 py-1 text-center font-mono-nexo font-bold text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setLocationStockExact(detailBook.id, loc.id, qty + 1)}
                          className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-mono-nexo text-[10px] uppercase font-bold text-[#5A5A66]">
                    Librerías en consignación ({bookstoreItems.length})
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setOnlyWithStock(false)}
                      className={`px-2.5 py-1 rounded-[6px] text-[10px] font-mono-nexo font-bold border border-[#0D0D0F] cursor-pointer ${
                        !onlyWithStock ? 'bg-[#0D0D0F] text-white' : 'bg-white text-[#0D0D0F]'
                      }`}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyWithStock(true)}
                      className={`px-2.5 py-1 rounded-[6px] text-[10px] font-mono-nexo font-bold border border-[#0D0D0F] cursor-pointer ${
                        onlyWithStock ? 'bg-[#901D78] text-white' : 'bg-white text-[#0D0D0F]'
                      }`}
                    >
                      Con stock ({bookstoreItems.filter((x) => x.qty > 0).length})
                    </button>
                  </div>
                </div>
              </div>

              {/* Lista scrolleable de librerías en 2 columnas */}
              <div className="p-4 overflow-y-auto flex-1 bg-[#F4F1E8]/60">
                {visibleStores.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#5A5A66] bg-white rounded-[10px] border-2 border-dashed border-[#0D0D0F]/20">
                    Ninguna librería tiene ejemplares de este título todavía.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {visibleStores.map(({ loc, qty }) => (
                      <div
                        key={loc.id}
                        className={`flex items-center justify-between gap-2 p-3 rounded-[10px] border-2 ${
                          qty > 0
                            ? 'bg-[#F7EAF4] border-[#901D78]'
                            : 'bg-white border-[#0D0D0F]/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0D0D0F] truncate">{loc.name}</div>
                          <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                            {loc.defaultSplit.bookstorePct}/{loc.defaultSplit.nexoPct}/
                            {loc.defaultSplit.authorPct}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setLocationStockExact(detailBook.id, loc.id, Math.max(0, qty - 1))
                            }
                            className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                            aria-label={`Restar 1 en ${loc.name}`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={qty}
                            onChange={(e) =>
                              setLocationStockExact(
                                detailBook.id,
                                loc.id,
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className={`nexo-input w-14 px-1.5 py-1 text-center font-mono-nexo font-bold text-xs ${
                              qty > 0 ? 'border-[#901D78] text-[#901D78]' : ''
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setLocationStockExact(detailBook.id, loc.id, qty + 1)}
                            className="nexo-icon-btn w-7 h-7 flex items-center justify-center font-bold text-xs"
                            aria-label={`Sumar 1 en ${loc.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer fijo */}
              <div className="p-3.5 border-t-2 border-[#0D0D0F] bg-[#F4F1E8] flex items-center justify-between shrink-0">
                <span className="text-[11px] text-[#5A5A66]">
                  Tocá fuera de la ventana o <strong>Listo</strong> para cerrar
                </span>
                <button
                  type="button"
                  onClick={() => setDetailBook(null)}
                  className="nexo-btn nexo-btn-dark px-5 py-2 text-xs"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Ajuste masivo de precios */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D0D0F]/60 flex items-center justify-center p-4">
          <div className="nexo-card-cream w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Ajuste masivo de precios</h3>
              <button type="button" onClick={() => setBulkOpen(false)} className="nexo-icon-btn p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5A5A66]">
              Actualiza todos los precios seleccionados y los encola para sincronizar en{' '}
              <strong>Google Sheets</strong> y <strong>nexoliterario.store</strong>. Los pedidos ya
              confirmados mantienen su precio congelado.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase mb-1">Porcentaje (%)</label>
                <input
                  type="number"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="w-full nexo-input px-3 py-2 text-sm font-mono-nexo"
                />
              </div>
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase mb-1">Redondear a $</label>
                <select
                  value={bulkRound}
                  onChange={(e) => setBulkRound(e.target.value)}
                  className="w-full nexo-input px-3 py-2 text-sm"
                >
                  <option value="1">Sin redondeo</option>
                  <option value="100">$100</option>
                  <option value="500">$500</option>
                  <option value="1000">$1.000</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-mono-nexo text-[10px] uppercase mb-1">Aplicar a</label>
              <select
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value as 'ALL' | BookType)}
                className="w-full nexo-input px-3 py-2 text-sm"
              >
                <option value="ALL">Todo el catálogo</option>
                <option value="NEXO">Solo libros NEXO</option>
                <option value="SOLO DISTRIBUCION">Solo DISTRIBUCIÓN</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBulkOpen(false)} className="nexo-btn bg-white px-4 py-2 text-xs">
                Cancelar
              </button>
              <button type="button" onClick={handleBulkApply} className="nexo-btn nexo-btn-primary px-4 py-2 text-xs">
                Aplicar ajuste
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nuevo / Editar libro */}
      {editBook && (
        <div className="fixed inset-0 z-50 bg-[#0D0D0F]/60 flex items-center justify-center p-4">
          <div className="nexo-card-cream w-full max-w-md p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                {editBook.id ? 'Editar libro' : 'Nuevo libro'}
              </h3>
              <button type="button" onClick={() => setEditBook(null)} className="nexo-icon-btn p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase mb-1">Título *</label>
                <input
                  value={editBook.title || ''}
                  onChange={(e) => setEditBook({ ...editBook, title: e.target.value })}
                  className="w-full nexo-input px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Autor</label>
                  <input
                    value={editBook.author === 'Autor externo' ? '' : editBook.author || ''}
                    onChange={(e) => setEditBook({ ...editBook, author: e.target.value })}
                    placeholder="Nombre y apellido del autor"
                    className="w-full nexo-input px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">ISBN / SKU</label>
                  <input
                    value={editBook.isbn || ''}
                    onChange={(e) => setEditBook({ ...editBook, isbn: e.target.value })}
                    placeholder="978..."
                    className="w-full nexo-input px-3 py-2 font-mono-nexo"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Tipo</label>
                  <select
                    value={editBook.type || 'NEXO'}
                    onChange={(e) => setEditBook({ ...editBook, type: e.target.value as BookType })}
                    className="w-full nexo-input px-3 py-2"
                  >
                    <option value="NEXO">NEXO</option>
                    <option value="SOLO DISTRIBUCION">SOLO DISTRIBUCION</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Género</label>
                  <input
                    value={editBook.genre || ''}
                    onChange={(e) => setEditBook({ ...editBook, genre: e.target.value })}
                    className="w-full nexo-input px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Precio PVP ($)</label>
                  <input
                    type="number"
                    value={editBook.price ?? 0}
                    onChange={(e) => setEditBook({ ...editBook, price: Number(e.target.value) })}
                    className="w-full nexo-input px-3 py-2 font-mono-nexo"
                  />
                </div>
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Stock mínimo</label>
                  <input
                    type="number"
                    value={editBook.minStock ?? 3}
                    onChange={(e) => setEditBook({ ...editBook, minStock: Number(e.target.value) })}
                    className="w-full nexo-input px-3 py-2 font-mono-nexo"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditBook(null)} className="nexo-btn bg-white px-4 py-2 text-xs">
                Cancelar
              </button>
              <button type="button" onClick={handleSaveNewOrEditBook} className="nexo-btn nexo-btn-primary px-4 py-2 text-xs">
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
