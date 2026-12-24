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
} from 'lucide-react';
import { IsbnBarcodeReader } from './IsbnBarcodeReader';
import { useGestionStore } from '../store/useGestionStore';
import type { BookType } from '../types/domain';
import { formatARS, formatAuthorDisplay, normalizeIsbn, playScanBeep } from '../utils/format';

type ScanMode = 'ASIGNAR' | 'INVENTARIO' | 'CARRITO';

export function ScannerView() {
  const books = useGestionStore((s) => s.books);
  const getDepotStock = useGestionStore((s) => s.getDepotStock);
  const adjustDepotStock = useGestionStore((s) => s.adjustDepotStock);
  const addToCart = useGestionStore((s) => s.addToCart);
  const assignBookIsbn = useGestionStore((s) => s.assignBookIsbn);
  const upsertBook = useGestionStore((s) => s.upsertBook);
  const showToast = useGestionStore((s) => s.showToast);

  const booksWithoutIsbn = useMemo(() => books.filter((b) => !b.isbn), [books]);
  const assignedCount = books.length - booksWithoutIsbn.length;
  const progressPct = books.length ? Math.round((assignedCount / books.length) * 100) : 0;

  const [mode, setMode] = useState<ScanMode>(assignedCount === 0 ? 'ASIGNAR' : 'INVENTARIO');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [lastCode, setLastCode] = useState('');

  // Paso 2 cuando se escanea un ISBN que no existe todavía
  const [pendingIsbn, setPendingIsbn] = useState('');
  const [pendingChoice, setPendingChoice] = useState<'EXISTENTE' | 'NUEVO'>('EXISTENTE');
  const [alsoAddStock, setAlsoAddStock] = useState(true);

  // Opción A: vincular a libro existente
  const [linkSearch, setLinkSearch] = useState('');
  const [linkBookId, setLinkBookId] = useState('');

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

  const filteredExistingBooks = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    const pool = [...books].sort((a, b) => Number(Boolean(a.isbn)) - Number(Boolean(b.isbn)));
    if (!q) return pool;
    return pool.filter(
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

      // Si ya existe en el catálogo:
      if (found) {
        setPendingIsbn('');
        if (mode === 'CARRITO') {
          addToCart(found.id, 1);
          pushRecent(code, found.title, 'Sumado al remito (+1)');
        } else if (mode === 'INVENTARIO') {
          adjustDepotStock(found.id, 1, 'INGRESO', 'Escáner ISBN (+1)');
          showToast(`+1 en Depósito Nexo: ${found.title}`);
          pushRecent(code, found.title, '+1 stock Depósito Nexo');
        } else {
          playScanBeep(true);
          showToast(`Ese ISBN ya pertenece a "${found.title}"`, 'info');
          pushRecent(code, found.title, 'Ya vinculado');
        }
        return;
      }

      // Si NO existe todavía: abrimos el paso 2 (Elegir existente o nuevo)
      playScanBeep(false);
      setPendingIsbn(code);
      setPendingChoice('EXISTENTE');
      setLinkSearch('');
      setLinkBookId('');
      setNewTitle('');
      setNewAuthor('');
      setNewType('NEXO');
      setNewGenre('');
      setNewPrice('');
      setNewStock('1');
      showToast(`ISBN ${code} listo: elegí libro existente o nuevo`, 'info');
    },
    [books, mode, addToCart, adjustDepotStock, showToast, pushRecent]
  );

  const handleAssignExisting = () => {
    if (!pendingIsbn || !linkBookId) return;
    const target = books.find((b) => b.id === linkBookId);
    if (!target) return;

    assignBookIsbn(target.id, pendingIsbn);
    if (mode === 'CARRITO') {
      addToCart(target.id, 1);
      pushRecent(pendingIsbn, target.title, 'ISBN asignado + sumado al remito');
    } else if (alsoAddStock || mode === 'INVENTARIO') {
      adjustDepotStock(target.id, 1, 'INGRESO', 'Alta de ISBN (+1)');
      pushRecent(pendingIsbn, target.title, 'ISBN asignado + 1 stock');
    } else {
      pushRecent(pendingIsbn, target.title, 'ISBN asignado');
    }

    setPendingIsbn('');
    setLinkBookId('');
    setLinkSearch('');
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

    // Buscar el ID generado por slugify para sumar stock/remito
    const created = useGestionStore.getState().books.find((b) => b.isbn === pendingIsbn);
    if (created) {
      if (initialQty > 0) {
        adjustDepotStock(created.id, initialQty, 'INGRESO', 'Alta de libro nuevo desde escáner');
      }
      if (mode === 'CARRITO') {
        addToCart(created.id, 1);
      }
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
        {/* Paso 1: Escaneo */}
        <div className="nexo-card p-4 sm:p-5 space-y-4">
          <div className="space-y-3">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                Paso 1 · Escaneá primero el código de barras
              </div>
              <h2 className="font-display text-xl font-bold text-[#0D0D0F]">
                Lector de código de barras ISBN
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMode('ASIGNAR')}
                className={`nexo-btn px-2 py-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
                  mode === 'ASIGNAR' ? 'nexo-btn-yellow' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span>Asignar ISBN</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('INVENTARIO')}
                className={`nexo-btn px-2 py-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
                  mode === 'INVENTARIO' ? 'nexo-btn-primary' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                <PackagePlus className="w-4 h-4 shrink-0" />
                <span>Inventariar</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('CARRITO')}
                className={`nexo-btn px-2 py-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
                  mode === 'CARRITO' ? 'nexo-btn-dark' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>Remito</span>
              </button>
            </div>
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
              Escribí el ISBN o escaneá con lector láser USB (confirma con Enter)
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
                Escanear
              </button>
            </div>
          </div>

          {/* Cámara móvil */}
          {cameraOpen ? (
            <IsbnBarcodeReader
              continuous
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
              Activar cámara en modo ráfaga
            </button>
          )}
        </div>

        {/* Paso 2: Elegir si es libro existente o nuevo */}
        {pendingIsbn && (
          <div className="nexo-card p-4 sm:p-5 bg-[#F7EAF4] border-[#901D78] space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                  Paso 2 · Código escaneado sin asignar
                </div>
                <div className="font-display text-lg font-bold text-[#0D0D0F] font-mono-nexo">
                  {pendingIsbn}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingIsbn('')}
                className="nexo-btn bg-white px-2.5 py-1 text-xs"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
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

            {pendingChoice === 'EXISTENTE' ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#5A5A66] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={linkSearch}
                    onChange={(e) => setLinkSearch(e.target.value)}
                    placeholder="Buscar título o autor..."
                    className="w-full nexo-input pl-8 pr-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={linkBookId}
                  onChange={(e) => setLinkBookId(e.target.value)}
                  className="w-full nexo-input px-3 py-2.5 text-sm font-bold"
                >
                  <option value="">Elegí el título...</option>
                  {filteredExistingBooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} — {formatAuthorDisplay(b.author, b.type)}{' '}
                      {b.isbn ? `(ya tiene: ${b.isbn})` : '(sin ISBN)'}
                    </option>
                  ))}
                </select>
                {mode === 'ASIGNAR' && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0D0D0F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoAddStock}
                      onChange={(e) => setAlsoAddStock(e.target.checked)}
                      className="accent-[#901D78]"
                    />
                    También sumar +1 al stock de Depósito Nexo
                  </label>
                )}
                <button
                  type="button"
                  disabled={!linkBookId}
                  onClick={handleAssignExisting}
                  className="w-full nexo-btn nexo-btn-primary py-2.5 px-4 text-sm flex items-center justify-center gap-2"
                >
                  <Link2 className="w-4 h-4" />
                  Asignar ISBN al libro elegido
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm">
                <div>
                  <label className="block font-mono-nexo text-[10px] uppercase mb-1">Título *</label>
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ej: Nombre del libro"
                    className="w-full nexo-input px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">Autor</label>
                    <input
                      value={newAuthor}
                      onChange={(e) => setNewAuthor(e.target.value)}
                      placeholder="Nombre y apellido"
                      className="w-full nexo-input px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">Tipo</label>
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
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">Género</label>
                    <input
                      value={newGenre}
                      onChange={(e) => setNewGenre(e.target.value)}
                      placeholder="Novela..."
                      className="w-full nexo-input px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">Precio PVP</label>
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
                    <label className="block font-mono-nexo text-[10px] uppercase mb-1">Stock inicial</label>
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
                  className="w-full nexo-btn nexo-btn-yellow py-2.5 px-4 text-sm flex items-center justify-center gap-2 mt-1"
                >
                  <Plus className="w-4 h-4" />
                  Cargar libro nuevo con este ISBN
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Historial de escaneo */}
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

        {/* Libros con stock actual */}
        <div className="nexo-card p-4 space-y-2">
          <h3 className="font-display font-bold text-xs uppercase text-[#5A5A66]">
            Libros con stock actual en Depósito
          </h3>
          <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
            {books
              .filter((b) => getDepotStock(b.id) > 0)
              .slice(0, 8)
              .map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between text-xs py-1 border-b border-[#0D0D0F]/10 last:border-none"
                >
                  <span className="truncate font-medium">{b.title}</span>
                  <span className="font-mono-nexo text-[#901D78] font-bold ml-2">
                    {getDepotStock(b.id)} u. · {formatARS(b.price)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
