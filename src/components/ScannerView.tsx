import { useCallback, useMemo, useState } from 'react';
import {
  Barcode,
  Camera,
  ShoppingCart,
  PackagePlus,
  Link2,
  CheckCircle2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { IsbnBarcodeReader } from './IsbnBarcodeReader';
import { useGestionStore } from '../store/useGestionStore';
import { formatARS, formatAuthorDisplay, normalizeIsbn, playScanBeep } from '../utils/format';

type ScanMode = 'ASIGNAR' | 'INVENTARIO' | 'CARRITO';

export function ScannerView() {
  const books = useGestionStore((s) => s.books);
  const getDepotStock = useGestionStore((s) => s.getDepotStock);
  const adjustDepotStock = useGestionStore((s) => s.adjustDepotStock);
  const addToCart = useGestionStore((s) => s.addToCart);
  const assignBookIsbn = useGestionStore((s) => s.assignBookIsbn);
  const showToast = useGestionStore((s) => s.showToast);

  const booksWithoutIsbn = useMemo(() => books.filter((b) => !b.isbn), [books]);
  const assignedCount = books.length - booksWithoutIsbn.length;
  const progressPct = books.length ? Math.round((assignedCount / books.length) * 100) : 0;

  // Si todavía no hay libros con ISBN cargado, arranca directo en modo Asignar ISBN
  const [mode, setMode] = useState<ScanMode>(assignedCount === 0 ? 'ASIGNAR' : 'INVENTARIO');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [lastCode, setLastCode] = useState('');
  const [unmatchedIsbn, setUnmatchedIsbn] = useState('');
  const [linkBookId, setLinkBookId] = useState('');

  // Estado específico para el modo "Asignar ISBN"
  const [targetBookId, setTargetBookId] = useState<string>(booksWithoutIsbn[0]?.id || '');
  const [targetSearch, setTargetSearch] = useState('');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [alsoAddStock, setAlsoAddStock] = useState(true);

  const [recentScans, setRecentScans] = useState<
    Array<{ id: string; isbn: string; title: string; action: string; time: string }>
  >([]);

  const targetBook = useMemo(
    () => books.find((b) => b.id === targetBookId) || booksWithoutIsbn[0] || null,
    [books, targetBookId, booksWithoutIsbn]
  );

  const filteredAssignBooks = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    const pool = booksWithoutIsbn.length > 0 ? booksWithoutIsbn : books;
    if (!q) return pool;
    return pool.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, booksWithoutIsbn, targetSearch]);

  const handleIsbn = useCallback(
    (rawCode: string) => {
      const code = normalizeIsbn(rawCode);
      if (!code) return;
      setLastCode(code);
      setUnmatchedIsbn('');

      // MODO 1: Asignar código de barras a un libro existente
      if (mode === 'ASIGNAR') {
        const duplicateOwner = books.find(
          (b) => b.isbn && normalizeIsbn(b.isbn) === code && b.id !== targetBook?.id
        );
        if (duplicateOwner) {
          playScanBeep(false);
          showToast(`Ese ISBN ya está asignado a "${duplicateOwner.title}"`, 'warning');
          return;
        }
        if (!targetBook) {
          showToast('Seleccioná un libro para asignarle el ISBN', 'warning');
          return;
        }

        assignBookIsbn(targetBook.id, code);
        if (alsoAddStock) {
          adjustDepotStock(targetBook.id, 1, 'INGRESO', 'Alta inicial de ISBN (+1)');
        }
        playScanBeep(true);

        setRecentScans((prev) =>
          [
            {
              id: `${Date.now()}`,
              isbn: code,
              title: targetBook.title,
              action: alsoAddStock ? 'ISBN asignado + 1 stock' : 'ISBN asignado',
              time: new Date().toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
            ...prev,
          ].slice(0, 12)
        );

        if (autoAdvance) {
          const remaining = books.filter((b) => !b.isbn && b.id !== targetBook.id);
          setTargetBookId(remaining[0]?.id || '');
        }
        return;
      }

      // MODO 2 & 3: Inventariar (+1) o Sumar al carrito
      const found = books.find((b) => normalizeIsbn(b.isbn) === code);
      if (!found) {
        playScanBeep(false);
        setUnmatchedIsbn(code);
        showToast(`ISBN ${code} no vinculado aún`, 'warning');
        return;
      }

      if (mode === 'INVENTARIO') {
        adjustDepotStock(found.id, 1, 'INGRESO', 'Escáner ISBN (+1)');
        showToast(`+1 en Depósito Nexo: ${found.title}`);
        setRecentScans((prev) =>
          [
            {
              id: `${Date.now()}`,
              isbn: code,
              title: found.title,
              action: '+1 stock Depósito Nexo',
              time: new Date().toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
            ...prev,
          ].slice(0, 12)
        );
      } else {
        addToCart(found.id, 1);
        setRecentScans((prev) =>
          [
            {
              id: `${Date.now()}`,
              isbn: code,
              title: found.title,
              action: 'Sumado al remito (+1)',
              time: new Date().toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
            ...prev,
          ].slice(0, 12)
        );
      }
    },
    [
      books,
      mode,
      targetBook,
      autoAdvance,
      alsoAddStock,
      assignBookIsbn,
      adjustDepotStock,
      addToCart,
      showToast,
    ]
  );

  const handleLinkAndProcess = () => {
    if (!linkBookId || !unmatchedIsbn) return;
    assignBookIsbn(linkBookId, unmatchedIsbn);
    const target = books.find((b) => b.id === linkBookId);
    if (target) {
      if (mode === 'INVENTARIO') {
        adjustDepotStock(target.id, 1, 'INGRESO', 'Alta de ISBN + Escáner');
      } else {
        addToCart(target.id, 1);
      }
      setRecentScans((prev) =>
        [
          {
            id: `${Date.now()}`,
            isbn: unmatchedIsbn,
            title: target.title,
            action: `ISBN vinculado y ${mode === 'INVENTARIO' ? '+1 stock' : '+1 carrito'}`,
            time: new Date().toLocaleTimeString('es-AR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          },
          ...prev,
        ].slice(0, 12)
      );
    }
    setUnmatchedIsbn('');
    setLinkBookId('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-4">
        <div className="nexo-card p-4 sm:p-5 space-y-4">
          <div className="space-y-3">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                Escáner ágil · PC (USB) y Móvil (Cámara)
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

          {/* Barra de progreso de catalogación ISBN */}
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

          {/* Selector de libro objetivo en modo ASIGNAR */}
          {mode === 'ASIGNAR' && (
            <div className="p-3.5 rounded-[10px] bg-[#F7EAF4] border-2 border-[#901D78] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                  Libro a vincular con el próximo escaneo
                </span>
                <div className="flex items-center gap-3 text-[11px] font-medium text-[#0D0D0F]">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoAddStock}
                      onChange={(e) => setAlsoAddStock(e.target.checked)}
                      className="accent-[#901D78]"
                    />
                    Sumar +1 stock
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAdvance}
                      onChange={(e) => setAutoAdvance(e.target.checked)}
                      className="accent-[#901D78]"
                    />
                    Pasar al siguiente
                  </label>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5A5A66] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={targetSearch}
                  onChange={(e) => setTargetSearch(e.target.value)}
                  placeholder="Filtrar título o autor..."
                  className="w-full nexo-input pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <select
                value={targetBook?.id || ''}
                onChange={(e) => setTargetBookId(e.target.value)}
                className="w-full nexo-input px-3 py-2 text-sm font-bold"
              >
                {filteredAssignBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} — {formatAuthorDisplay(b.author, b.type)} {b.isbn ? `(${b.isbn})` : ''}
                  </option>
                ))}
              </select>

              {targetBook && (
                <div className="flex items-center justify-between text-xs bg-white px-3 py-2 rounded-[8px] border border-[#0D0D0F]">
                  <div className="min-w-0">
                    <div className="font-bold text-[#0D0D0F] truncate">{targetBook.title}</div>
                    <div className="text-[11px] text-[#5A5A66]">
                      {formatAuthorDisplay(targetBook.author, targetBook.type)} · {targetBook.type}
                    </div>
                  </div>
                  <span className="font-mono-nexo text-[10px] px-2 py-0.5 rounded bg-[#F5D000] border border-[#0D0D0F] font-bold shrink-0">
                    {targetBook.isbn ? targetBook.isbn : 'LISTO'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Entrada USB / Manual */}
          <div className="space-y-1.5">
            <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66]">
              {mode === 'ASIGNAR'
                ? 'Escaneá el código con lector USB o escribí el ISBN para asignarlo'
                : 'Escribí el ISBN o escaneá con lector láser USB (confirma con Enter)'}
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
                {mode === 'ASIGNAR' ? 'Asignar' : 'Cotejar'}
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

        {/* ISBN nuevo sin vincular (en modo INVENTARIO o CARRITO) */}
        {unmatchedIsbn && mode !== 'ASIGNAR' && (
          <div className="nexo-card p-4 bg-[#F7EAF4] border-[#901D78] space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#901D78] shrink-0 mt-0.5" />
              <div>
                <div className="font-display font-bold text-[#0D0D0F] text-sm">
                  ISBN no registrado:{' '}
                  <span className="font-mono-nexo text-[#901D78]">{unmatchedIsbn}</span>
                </div>
                <p className="text-xs text-[#5A5A66]">
                  Elegí a qué libro del catálogo pertenece para vincularlo ahora mismo (también quedará
                  como SKU de SitioSimple).
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={linkBookId}
                onChange={(e) => setLinkBookId(e.target.value)}
                className="flex-1 nexo-input px-3 py-2 text-sm"
              >
                <option value="">Seleccionar libro del catálogo...</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} {b.isbn ? `(actual: ${b.isbn})` : '(sin ISBN)'}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!linkBookId}
                onClick={handleLinkAndProcess}
                className="nexo-btn nexo-btn-primary px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" />
                Vincular y sumar
              </button>
            </div>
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

        {/* Vista rápida de libros con stock */}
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
