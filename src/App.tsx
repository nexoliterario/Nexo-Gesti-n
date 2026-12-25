import { Suspense, lazy, useEffect, useState } from 'react';
import {
  BookOpen,
  FileText,
  Barcode,
  ShoppingCart,
  BadgeDollarSign,
  MapPin,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  Loader2,
  Menu,
  X,
  Search,
} from 'lucide-react';
import { useGestionStore } from './store/useGestionStore';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchAuthorizedSessionUser } from './services/supabaseSync';
import type { ActiveTab } from './types/domain';
import { NexoGestionLogo } from './components/NexoGestionLogo';
import { LoginView } from './components/LoginView';
import { CatalogView } from './components/CatalogView';
import { CommandPalette } from './components/CommandPalette';

// Code-splitting: html5-qrcode y vistas secundarias solo se descargan al abrirlas
const QuotesView = lazy(() =>
  import('./components/QuotesView').then((m) => ({ default: m.QuotesView }))
);
const ScannerView = lazy(() =>
  import('./components/ScannerView').then((m) => ({ default: m.ScannerView }))
);
const CartOrdersView = lazy(() =>
  import('./components/CartOrdersView').then((m) => ({ default: m.CartOrdersView }))
);
const SalesView = lazy(() =>
  import('./components/SalesView').then((m) => ({ default: m.SalesView }))
);
const LocationsView = lazy(() =>
  import('./components/LocationsView').then((m) => ({ default: m.LocationsView }))
);
const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof BookOpen }> = [
  { id: 'catalogo', label: 'Catálogo & Precios', shortLabel: 'Catálogo', icon: BookOpen },
  { id: 'presupuestos', label: 'Presupuestos', shortLabel: 'Presup.', icon: FileText },
  { id: 'escaner', label: 'Escáner ISBN', shortLabel: 'Escáner', icon: Barcode },
  { id: 'pedidos', label: 'Remitos & Pedidos', shortLabel: 'Remitos', icon: ShoppingCart },
  { id: 'ventas', label: 'Ventas', shortLabel: 'Ventas', icon: BadgeDollarSign },
  { id: 'posesion', label: 'Posesión & Librerías', shortLabel: 'Posesión', icon: MapPin },
  { id: 'admin', label: 'Admin & Sync', shortLabel: 'Admin', icon: ShieldCheck },
];

export default function App() {
  const currentUser = useGestionStore((s) => s.currentUser);
  const activeTab = useGestionStore((s) => s.activeTab);
  const books = useGestionStore((s) => s.books);
  const cartItems = useGestionStore((s) => s.cartItems);
  const toast = useGestionStore((s) => s.toast);
  const setActiveTab = useGestionStore((s) => s.setActiveTab);
  const setAuthenticatedUser = useGestionStore((s) => s.setAuthenticatedUser);
  const setAuthError = useGestionStore((s) => s.setAuthError);
  const setAuthChecking = useGestionStore((s) => s.setAuthChecking);
  const hydrateFromSupabase = useGestionStore((s) => s.hydrateFromSupabase);
  const logout = useGestionStore((s) => s.logout);
  const [moreOpen, setMoreOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    const handleSession = async (email?: string | null) => {
      if (!email || !active) return;
      setAuthChecking(true);
      const check = await fetchAuthorizedSessionUser(email);
      if (!active) return;
      if (!check.user) {
        await supabase!.auth.signOut();
        setAuthenticatedUser(null);
        if (check.reason === 'ERROR') {
          setAuthError(`Error al validar permisos en Supabase: ${check.message || 'desconocido'}`);
        } else {
          setAuthError(
            `Ingresaste con "${email}", pero ese correo no está en la lista blanca de authorized_users. Usá el correo autorizado o agregalo como admin en Supabase.`
          );
        }
        return;
      }
      setAuthenticatedUser(check.user);
      await hydrateFromSupabase();
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAuthError(`Error de sesión: ${error.message}`);
        return;
      }
      void handleSession(data.session?.user?.email);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void handleSession(session?.user?.email);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [setAuthenticatedUser, setAuthError, setAuthChecking, hydrateFromSupabase]);

  if (!currentUser) {
    return <LoginView />;
  }

  const cartUnits = cartItems.reduce((s, i) => s + i.quantity, 0);
  const missingIsbnCount = books.filter((b) => !b.isbn).length;
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.id !== 'admin' || currentUser.role === 'admin'
  );
  // 4 destinos primarios + botón "Más" en móvil para evitar botones apretados (<50px)
  const mobilePrimaryIds: ActiveTab[] = ['catalogo', 'escaner', 'pedidos', 'ventas'];
  const mobilePrimaryItems = visibleNavItems.filter((i) => mobilePrimaryIds.includes(i.id));
  const mobileMoreItems = visibleNavItems.filter((i) => !mobilePrimaryIds.includes(i.id));
  const isMoreActive = mobileMoreItems.some((i) => i.id === activeTab);

  return (
    <div className="min-h-screen bg-[#F4F1E8] text-[#1C1C22] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0D0D0F] text-white border-r-2 border-[#0D0D0F] p-4 sticky top-0 h-screen justify-between">
        <div className="space-y-6">
          <div className="pt-1">
            <NexoGestionLogo inverted />
          </div>

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[8px] bg-white/10 border border-white/15 text-xs text-white/75 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5" />
              Buscar...
            </span>
            <kbd className="font-mono-nexo text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-white/70 border border-white/15">
              Ctrl+K
            </kbd>
          </button>

          <nav className="space-y-1.5">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[8px] font-display font-bold text-sm border-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#901D78] text-white border-[#F5D000] shadow-[3px_3px_0_#F5D000]'
                      : 'bg-transparent text-white/80 border-transparent hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.id === 'pedidos' && cartUnits > 0 && (
                    <span className="font-mono-nexo text-[10px] px-1.5 py-0.5 rounded bg-[#F5D000] text-[#0D0D0F] font-bold">
                      {cartUnits}
                    </span>
                  )}
                  {item.id === 'escaner' && missingIsbnCount > 0 && (
                    <span className="font-mono-nexo text-[9px] px-1.5 py-0.5 rounded bg-white/15 text-[#F5D000] font-bold">
                      {missingIsbnCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-white/15">
          <div className="px-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-xs truncate">{currentUser.name}</div>
              {isSupabaseConfigured && (
                <span className="inline-flex items-center gap-1 font-mono-nexo text-[9px] text-emerald-400 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  LIVE
                </span>
              )}
            </div>
            <div className="font-mono-nexo text-[10px] text-[#F5D000] uppercase truncate">
              {currentUser.role} · {currentUser.email}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-[6px] border border-white/25 text-xs text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-0">
        {/* Top bar móvil / tablet */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#0D0D0F] text-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between border-b-2 border-[#901D78]">
          <NexoGestionLogo inverted compact />
          <div className="flex items-center gap-2">
            <span className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">
              {currentUser.role}
            </span>
            <button
              type="button"
              onClick={logout}
              className="p-1.5 rounded border border-white/25 text-white/80"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'catalogo' && <CatalogView />}
          <Suspense
            fallback={
              <div className="nexo-card p-8 flex items-center justify-center gap-2 text-sm text-[#5A5A66]">
                <Loader2 className="w-4 h-4 animate-spin text-[#901D78]" />
                <span>Cargando sección...</span>
              </div>
            }
          >
            {activeTab === 'presupuestos' && <QuotesView />}
            {activeTab === 'escaner' && <ScannerView />}
            {activeTab === 'pedidos' && <CartOrdersView />}
            {activeTab === 'ventas' && <SalesView />}
            {activeTab === 'posesion' && <LocationsView />}
            {activeTab === 'admin' && currentUser.role === 'admin' && <AdminView />}
          </Suspense>
        </main>
      </div>

      {/* Bottom Tab Bar móvil (5 espacios cómodos: 4 primarios + Más) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D0D0F] text-white border-t-2 border-[#901D78] pb-[env(safe-area-inset-bottom)] grid grid-cols-5">
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMoreOpen(false);
              }}
              className={`relative flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-display font-bold min-h-[56px] ${
                active ? 'text-[#F5D000]' : 'text-white/75'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="leading-none">{item.shortLabel}</span>
              {item.id === 'pedidos' && cartUnits > 0 && (
                <span className="absolute top-1.5 right-3 font-mono-nexo text-[9px] px-1 rounded-full bg-[#901D78] text-white border border-[#F5D000]">
                  {cartUnits}
                </span>
              )}
              {item.id === 'escaner' && missingIsbnCount > 0 && (
                <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-[#F5D000]" />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-display font-bold min-h-[56px] ${
            moreOpen || isMoreActive ? 'text-[#F5D000]' : 'text-white/75'
          }`}
          aria-label="Más secciones"
        >
          {moreOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          <span className="leading-none">Más</span>
        </button>
      </nav>

      {/* Drawer táctil "Más" en móvil */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#0D0D0F]/60 flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[#F4F1E8] border-t-4 border-[#0D0D0F] rounded-t-[16px] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <div>
                <div className="font-display font-bold text-base text-[#0D0D0F]">Más secciones</div>
                <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                  {currentUser.name} · {currentUser.role.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="nexo-icon-btn p-1.5"
                aria-label="Cerrar menú"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {mobileMoreItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMoreOpen(false);
                    }}
                    className={`w-full nexo-btn px-4 py-3 text-sm flex items-center gap-3 ${
                      active ? 'nexo-btn-primary' : 'bg-white text-[#0D0D0F]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  logout();
                }}
                className="w-full nexo-btn bg-white text-[#901D78] border-[#901D78] px-4 py-3 text-sm flex items-center gap-3 mt-1"
              >
                <LogOut className="w-5 h-5" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-6 right-4 z-50 px-4 py-2.5 rounded-[10px] border-2 border-[#0D0D0F] shadow-[4px_4px_0_#0D0D0F] flex items-center gap-2 text-xs font-bold ${
            toast.kind === 'warning'
              ? 'bg-[#F5D000] text-[#0D0D0F]'
              : toast.kind === 'info'
              ? 'bg-[#F7EAF4] text-[#6D145B]'
              : 'bg-[#901D78] text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
