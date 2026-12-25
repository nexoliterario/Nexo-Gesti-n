import { useCallback, useMemo, useState } from 'react';
import {
  Barcode,
  Camera,
  ShoppingCart,
  PackagePlus,
  Link2,
  CheckCircle2,
  Plus,
  Search,
  BookOpen,
  X,
} from 'lucide-react';
import { IsbnBarcodeReader } from './IsbnBarcodeReader';
import { useGestionStore } from '../store/useGestionStore';
import type { Book, BookType } from '../types/domain';
import { formatARS, formatAuthorDisplay, normalizeIsbn, playScanBeep } from '../utils/format';

export function ScannerView() {
  const books = useGestionStore((s) => s.books);
  const getDepotStock = useGestionStore((s) => s.getDepotStock);
  const adjustDepotStock = useGestionStore((s) => s.adjustDepotStock);
  const addToCart = useGestionStore((s) => s.addToCart);
  const assignBookIsbn = useGestionStore((s) => s.assignBookIsbn);
  const upsertBook = useGestionStore((s) => s.upsertBook);
  const setActiveTab = useGestionStore((s) => s.setActiveTab);
  const showToast = useGestionStore((s) => s.showToast);

  const booksWithoutIsbn = useMemo(() => books.filter((b) => !b.isbn), [books]);
  const assignedCount = books.length - booksWithoutIsbn.length;
  const progressPct = books.length ? Math.round((assignedCount / books.length) * 100) : 0;

  const [cameraOpen, setCameraOpen] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [lastCode, setLastCode] = useState('');

  // Modal cuando SÍ se reconoce el libro
  const [foundBook, setFoundBook] = useState<Book | null>(null);
  const [foundQty, setFoundQty] = useState(1);

  // Modal cuando NO se reconoce el ISBN
  const [pendingIsbn, setPendingIsbn] = useState('');
  const [pendingChoice, setPendingChoice] = useState<'EXISTENTE' | 'NUEVO'>('EXISTENTE');
  const [linkSearch, setLinkSearch] = useState('');

  // Opción B: crear libro nuevo
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newType, setNewType] = useState<BookType>('NEXO');
  const [newGenre, setNewGenre] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('1');

  const [recentScans, setRecentScans] = useState<
    Array<{ id: string; isbn: string; title: string; action: string; time: string }>
  >([]);

  const pushRecent = useCallback((isbn: string, title: string, action: string) => {
    setRecentScans((prev) =>
      [
        {
          id: `${Date.now()}`,
          isbn,
          title,
          action,
          time: new Date().toLocaleTimeString('es-AR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
        ...prev,
      ].slice(0, 12)
    );
  }, []);

  const matchingBooks = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    const sorted = [...books].sort((a, b) => Number(Boolean(a.isbn)) - Number(Boolean(b.isbn)));
    if (!q) return sorted.slice(0, 20);
    return sorted.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.genre.toLowerCase().includes(q)
    );
  }, [books, linkSearch]);

  const handleIsbn = useCallback(
    (rawCode: string) => {
      const code = normalizeIsbn(rawCode);
      if (!code) return;
      setLastCode(code);

      const found = books.find((b) => b.isbn && normalizeIsbn(b.isbn) === code);

      if (found) {
        playScanBeep(true);
        setCameraOpen(false);
        setPendingIsbn('');
        setFoundBook(found);
        setFoundQty(1);
        return;
      }

      playScanBeep(false);
      setCameraOpen(false);
      setFoundBook(null);
      setPendingIsbn(code);
      setPendingChoice('EXISTENTE');
      setLinkSearch('');
      setNewTitle('');
      setNewAuthor('');
      setNewType('NEXO');
      setNewGenre('');
      setNewPrice('');
      setNewStock('1');
    },
    [books]
  );

  const handleFoundToInventory = (goToCatalog: boolean) => {
    if (!foundBook) return;
    const qty = Math.max(1, foundQty);
    adjustDepotStock(foundBook.id, qty, 'INGRESO', 'Escáner ISBN');
    showToast(`+${qty} en Depósito Nexo: ${foundBook.title}`);
    pushRecent(foundBook.isbn, foundBook.title, `+${qty} stock Depósito Nexo`);
    setFoundBook(null);
    if (goToCatalog) setActiveTab('catalogo');
  };

  const handleFoundToRemito = () => {
    if (!foundBook) return;
    const qty = Math.max(1, foundQty);
    addToCart(foundBook.id, qty);
    pushRecent(foundBook.isbn, foundBook.title, `Sumado al remito (+${qty})`);
    setFoundBook(null);
    setActiveTab('pedidos');
  };

  const handlePickExistingBook = (book: Book) => {
    if (!pendingIsbn) return;
    assignBookIsbn(book.id, pendingIsbn);
    pushRecent(pendingIsbn, book.title, 'ISBN asignado');
    setPendingIsbn('');
    // Abre directamente la ventana de acciones para ese libro
    setFoundBook({ ...book, isbn: pendingIsbn });
    setFoundQty(1);
  };

  const handleCreateNewBook = () => {
    if (!pendingIsbn || !newTitle.trim()) return;
    const cleanTitle = newTitle.trim();
    const initialQty = Math.max(0, Number(newStock) || 0);

    upsertBook({
      isbn: pendingIsbn,
      title: cleanTitle,
      author: newAuthor.trim() || (newType === 'NEXO' ? 'Nexo Editorial' : ''),
      type: newType,
      genre: newGenre.trim() || 'Narrativa',
      price: Math.max(0, Number(newPrice) || 0),
      minStock: 3,
    });

    const created = useGestionStore.getState().books.find((b) => b.isbn === pendingIsbn);
    if (created && initialQty > 0) {
      adjustDepotStock(created.id, initialQty, 'INGRESO', 'Alta de libro nuevo desde escáner');
    }

    pushRecent(
      pendingIsbn,
      cleanTitle,
      `Libro nuevo creado${initialQty > 0 ? ` (+${initialQty} stock)` : ''}`
    );
    setPendingIsbn('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-4">
        <div className="nexo-card p-4 sm:p-5 space-y-4">
          <div>
            <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
              PC (USB) y Móvil (Cámara)
            </div>
            <h2 className="font-display text-xl font-bold text-[#0D0D0F]">
              Escáner de código de barras ISBN
            </h2>
            <p className="text-xs text-[#5A5A66] mt-0.5">
              Escaneá el libro: si ya existe te lleva a <strong>Inventario</strong> o a un{' '}
              <strong>Remito nuevo</strong>; si es nuevo te deja vincularlo o cargarlo ahí mismo.
            </p>
          </div>

          {/* Barra de progreso */}
          <div className="p-3 rounded-[10px] bg-[#F4F1E8] border-2 border-[#0D0D0F] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#0D0D0F]">Progreso de códigos ISBN</span>
              <span className="font-mono-nexo font-bold text-[#901D78]">
                {assignedCount} / {books.length} ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white border border-[#0D0D0F] overflow-hidden">
              <div
                className="h-full bg-[#901D78] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Entrada USB / Manual */}
          <div className="space-y-1.5">
            <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66]">
              Escribí el ISBN o escaneá con lector láser USB (Enter)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-[#5A5A66] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={manualIsbn}
                  onChange={(e) => setManualIsbn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleIsbn(manualIsbn);
                      setManualIsbn('');
                    }
                  }}
                  placeholder="978987..."
                  className="w-full nexo-input pl-9 pr-3 py-2.5 text-sm font-mono-nexo"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  handleIsbn(manualIsbn);
                  setManualIsbn('');
                }}
                className="nexo-btn nexo-btn-dark px-4 py-2 text-xs"
              >
                Buscar
              </button>
            </div>
          </div>

          {/* Cámara móvil */}
          {cameraOpen ? (
            <IsbnBarcodeReader
              continuous={false}
              onDetected={handleIsbn}
              onCancel={() => setCameraOpen(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="w-full nexo-btn nexo-btn-primary py-3.5 px-4 text-sm flex items-center justify-center gap-2"
            >
              <Camera className="w-5 h-5" />
              Activar cámara para escanear ISBN
            </button>
          )}
        </div>
      </div>

      {/* Columna derecha */}
      <div className="lg:col-span-5 space-y-4">
        <div className="nexo-card-dark p-4">
          <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">Estado rápido</div>
          <div className="flex items-center justify-between mt-1.5">
            <div>
              <div className="text-xs text-white/70">Último código</div>
              <div className="font-mono-nexo font-bold text-sm">{lastCode || '—'}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-white/70">Libros sin ISBN</div>
              <div className="font-display font-bold text-xl text-[#F5D000]">
                {booksWithoutIsbn.length}
              </div>
            </div>
          </div>
        </div>

        <div className="nexo-card p-4 space-y-3">
          <h3 className="font-display font-bold text-sm text-[#0D0D0F]">
            Últimas lecturas de la sesión
          </h3>
          {recentScans.length === 0 ? (
            <p className="text-xs text-[#5A5A66] py-4 text-center">
              Todavía no escaneaste ningún libro en esta sesión.
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {recentScans.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-2 p-2.5 rounded-[8px] bg-[#F4F1E8] border border-[#0D0D0F]/20"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#0D0D0F] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#901D78] shrink-0" />
                      <span className="truncate">{s.title}</span>
                    </div>
                    <div className="font-mono-nexo text-[10px] text-[#5A5A66] mt-0.5">
                      {s.isbn} · {s.action}
                    </div>
                  </div>
                  <span className="font-mono-nexo text-[10px] text-[#5A5A66] shrink-0">
                    {s.time}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* VENTANA FLOTANTE 1: Libro RECONOCIDO */}
      {foundBook && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0D0F]/70 flex items-center justify-center p-4"
          onClick={() => setFoundBook(null)}
        >
          <div
            className="nexo-card-cream w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                {foundBook.coverUrl ? (
                  <img
                    src={foundBook.coverUrl}
                    alt={foundBook.title}
                    className="w-12 h-16 rounded-[6px] border-2 border-[#0D0D0F] object-cover shrink-0 bg-[#EAE5D7]"
                  />
                ) : (
                  <div className="w-12 h-16 rounded-[6px] border-2 border-[#0D0D0F] bg-[#EAE5D7] flex items-center justify-center shrink-0 font-display text-xs font-bold text-[#5A5A66]">
                    {foundBook.title.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                    Libro reconocido ✓
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#0D0D0F] leading-snug">
                    {foundBook.title}
                  </h3>
                  <p className="text-xs text-[#5A5A66]">
                    {formatAuthorDisplay(foundBook.author, foundBook.type)} · {formatARS(foundBook.price)}
                  </p>
                  <p className="font-mono-nexo text-[10px] text-[#0D0D0F] mt-1">
                    ISBN: {foundBook.isbn} · Stock Depósito: <strong>{getDepotStock(foundBook.id)} u.</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFoundBook(null)}
                className="nexo-icon-btn p-1.5 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-[8px] bg-white border-2 border-[#0D0D0F]">
              <span className="text-xs font-bold text-[#0D0D0F]">Cantidad</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFoundQty((q) => Math.max(1, q - 1))}
                  className="nexo-icon-btn w-8 h-8 flex items-center justify-center font-bold"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  value={foundQty}
                  onChange={(e) => setFoundQty(Math.max(1, Number(e.target.value) || 1))}
                  className="nexo-input w-16 px-2 py-1 text-center font-mono-nexo font-bold"
                />
                <button
                  type="button"
                  onClick={() => setFoundQty((q) => q + 1)}
                  className="nexo-icon-btn w-8 h-8 flex items-center justify-center font-bold"
                >
                  +
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleFoundToInventory(false)}
                className="w-full nexo-btn nexo-btn-primary py-3 px-4 text-sm flex items-center justify-center gap-2"
              >
                <PackagePlus className="w-4 h-4" />
                Sumar +{foundQty} al inventario (Depósito Nexo)
              </button>
              <button
                type="button"
                onClick={() => handleFoundToInventory(true)}
                className="w-full nexo-btn bg-white text-[#0D0D0F] py-2.5 px-4 text-xs flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                Sumar +{foundQty} e ir a Catálogo
              </button>
              <button
                type="button"
                onClick={handleFoundToRemito}
                className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2"
              >
                <ShoppingCart className="w-4 h-4" />
                Sumar +{foundQty} y abrir Remito nuevo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VENTANA FLOTANTE 2: ISBN NO RECONOCIDO (Existente o Nuevo) */}
      {pendingIsbn && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0D0F]/70 flex items-center justify-center p-4"
          onClick={() => setPendingIsbn('')}
        >
          <div
            className="nexo-card-cream w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header fijo */}
            <div className="p-4 border-b-2 border-[#0D0D0F] bg-[#F4F1E8] flex items-start justify-between gap-2 shrink-0">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                  Código ISBN no encontrado
                </div>
                <h3 className="font-display font-mono-nexo text-lg font-bold text-[#0D0D0F]">
                  {pendingIsbn}
                </h3>
                <p className="text-xs text-[#5A5A66]">
                  ¿Es para un libro existente o para cargar uno nuevo?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingIsbn('')}
                className="nexo-icon-btn p-1.5 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs Existente / Nuevo */}
            <div className="p-3 border-b border-[#0D0D0F]/15 bg-white grid grid-cols-2 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingChoice('EXISTENTE')}
                className={`nexo-btn py-2.5 px-3 text-xs flex items-center justify-center gap-1.5 ${
                  pendingChoice === 'EXISTENTE' ? 'nexo-btn-primary' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                Libro existente
              </button>
              <button
                type="button"
                onClick={() => setPendingChoice('NUEVO')}
                className={`nexo-btn py-2.5 px-3 text-xs flex items-center justify-center gap-1.5 ${
                  pendingChoice === 'NUEVO' ? 'nexo-btn-yellow' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                <Plus className="w-4 h-4" />
                Libro nuevo
              </button>
            </div>

            {/* Body scrolleable */}
            <div className="p-4 overflow-y-auto flex-1">
              {pendingChoice === 'EXISTENTE' ? (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#5A5A66] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      autoFocus
                      value={linkSearch}
                      onChange={(e) => setLinkSearch(e.target.value)}
                      placeholder="Escribí parte del título o autor..."
                      className="w-full nexo-input pl-9 pr-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    {matchingBooks.length === 0 ? (
                      <div className="p-5 text-center text-xs text-[#5A5A66] bg-white rounded-[8px] border-2 border-dashed border-[#0D0D0F]/20">
                        No encontramos coincidencias. Probá otra palabra o elegí{' '}
                        <strong>Libro nuevo</strong>.
                      </div>
                    ) : (
                      matchingBooks.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handlePickExistingBook(b)}
                          className="w-full text-left p-3 rounded-[10px] bg-white border-2 border-[#0D0D0F] hover:bg-[#F7EAF4] hover:border-[#901D78] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-display font-bold text-sm text-[#0D0D0F] truncate">
                              {b.title}
                            </div>
                            <div className="text-[11px] text-[#5A5A66] truncate">
                              {formatAuthorDisplay(b.author, b.type)} · {formatARS(b.price)}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono-nexo text-[10px] font-bold px-2 py-1 rounded bg-[#901D78] text-white inline-flex items-center gap-1">
                            <Link2 className="w-3 h-3" />
                            Asignar
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-sm">
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                      Título *
                    </label>
                    <input
                      autoFocus
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Nombre del libro"
                      className="w-full nexo-input px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                        Autor
                      </label>
                      <input
                        value={newAuthor}
                        onChange={(e) => setNewAuthor(e.target.value)}
                        placeholder="Nombre y apellido"
                        className="w-full nexo-input px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                        Tipo
                      </label>
                      <select
                        value={newType}
                        onChange={(e) => setNewType(e.target.value as BookType)}
                        className="w-full nexo-input px-3 py-2"
                      >
                        <option value="NEXO">NEXO</option>
                        <option value="SOLO DISTRIBUCION">SOLO DISTRIBUCION</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                        Género
                      </label>
                      <input
                        value={newGenre}
                        onChange={(e) => setNewGenre(e.target.value)}
                        placeholder="Novela..."
                        className="w-full nexo-input px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                        Precio PVP
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        placeholder="25000"
                        className="w-full nexo-input px-2.5 py-2 text-xs font-mono-nexo"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-nexo text-[10px] uppercase mb-1">
                        Stock inicial
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newStock}
                        onChange={(e) => setNewStock(e.target.value)}
                        className="w-full nexo-input px-2.5 py-2 text-xs font-mono-nexo"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!newTitle.trim()}
                    onClick={handleCreateNewBook}
                    className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2 mt-1"
                  >
                    <Plus className="w-4 h-4" />
                    Cargar libro nuevo con este ISBN
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
