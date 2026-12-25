import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, BookOpen, Building2, ShoppingCart, ArrowRight, X } from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import type { ActiveTab } from '../types/domain';
import { formatARS, formatAuthorDisplay } from '../utils/format';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_NAV: Array<{ tab: ActiveTab; label: string; adminOnly?: boolean }> = [
  { tab: 'catalogo', label: 'Catálogo & Precios' },
  { tab: 'presupuestos', label: 'Presupuestos' },
  { tab: 'escaner', label: 'Escáner ISBN' },
  { tab: 'pedidos', label: 'Remitos & Pedidos' },
  { tab: 'ventas', label: 'Ventas' },
  { tab: 'posesion', label: 'Posesión & Librerías' },
  { tab: 'admin', label: 'Admin & Sync', adminOnly: true },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const orders = useGestionStore((s) => s.orders);
  const currentUser = useGestionStore((s) => s.currentUser);
  const setActiveTab = useGestionStore((s) => s.setActiveTab);
  const addToCart = useGestionStore((s) => s.addToCart);

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const navMatches = useMemo(
    () =>
      QUICK_NAV.filter(
        (n) =>
          (!n.adminOnly || currentUser?.role === 'admin') &&
          (!q || n.label.toLowerCase().includes(q))
      ),
    [q, currentUser?.role]
  );

  const bookMatches = useMemo(() => {
    if (!q) return [];
    return books
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.isbn || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [books, q]);

  const locMatches = useMemo(() => {
    if (!q) return [];
    return locations.filter((l) => l.name.toLowerCase().includes(q)).slice(0, 4);
  }, [locations, q]);

  const orderMatches = useMemo(() => {
    if (!q) return [];
    return orders
      .filter(
        (o) =>
          o.number.toLowerCase().includes(q) || o.locationName.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [orders, q]);

  if (!open) return null;

  const go = (tab: ActiveTab) => {
    setActiveTab(tab);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0D0D0F]/70 flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
    >
      <div
        className="nexo-card-cream w-full max-w-xl max-h-[75vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3 border-b-2 border-[#0D0D0F] bg-white flex items-center gap-2.5 shrink-0">
          <Search className="w-4 h-4 text-[#901D78] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar libro, ISBN, librería, remito o ir a una sección..."
            className="flex-1 bg-transparent outline-none text-sm font-medium text-[#0D0D0F]"
          />
          <button
            type="button"
            onClick={onClose}
            className="nexo-icon-btn p-1 shrink-0"
            aria-label="Cerrar buscador"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto space-y-4">
          {bookMatches.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                Libros
              </div>
              {bookMatches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] bg-white border border-[#0D0D0F]/15 hover:border-[#901D78]"
                >
                  <button
                    type="button"
                    onClick={() => go('catalogo')}
                    className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#901D78] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#0D0D0F] truncate">{b.title}</div>
                      <div className="text-[10px] text-[#5A5A66] truncate">
                        {formatAuthorDisplay(b.author, b.type)} · {formatARS(b.price)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addToCart(b.id, 1);
                      go('pedidos');
                    }}
                    className="nexo-btn nexo-btn-yellow px-2 py-1 text-[10px] shrink-0"
                  >
                    + Remito
                  </button>
                </div>
              ))}
            </div>
          )}

          {locMatches.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                Librerías / Ubicaciones
              </div>
              {locMatches.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => go('posesion')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-[8px] bg-white border border-[#0D0D0F]/15 hover:border-[#901D78] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <Building2 className="w-4 h-4 text-[#901D78]" />
                    {l.name}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5A5A66]" />
                </button>
              ))}
            </div>
          )}

          {orderMatches.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                Remitos / Ventas
              </div>
              {orderMatches.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => go('pedidos')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-[8px] bg-white border border-[#0D0D0F]/15 hover:border-[#901D78] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs">
                    <ShoppingCart className="w-4 h-4 text-[#901D78]" />
                    <strong className="font-mono-nexo">{o.number}</strong>
                    <span className="text-[#5A5A66]">{o.locationName}</span>
                  </span>
                  <span className="font-mono-nexo text-[11px] font-bold">{formatARS(o.pvpTotal)}</span>
                </button>
              ))}
            </div>
          )}

          {navMatches.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 font-mono-nexo text-[10px] uppercase font-bold text-[#5A5A66]">
                Ir a sección
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {navMatches.map((n) => (
                  <button
                    key={n.tab}
                    type="button"
                    onClick={() => go(n.tab)}
                    className="flex items-center justify-between px-3 py-2 rounded-[8px] bg-white border border-[#0D0D0F]/15 hover:bg-[#F7EAF4] hover:border-[#901D78] text-xs font-bold cursor-pointer"
                  >
                    <span>{n.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#5A5A66]" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-3 py-2 border-t border-[#0D0D0F]/10 bg-[#F4F1E8] text-[10px] font-mono-nexo text-[#5A5A66] flex justify-between">
          <span>Esc para cerrar</span>
          <span>Ctrl+K desde cualquier sección</span>
        </div>
      </div>
    </div>
  );
}
