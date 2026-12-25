import { useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  RefreshCw,
  ExternalLink,
  History,
  CheckCircle2,
  Clock,
  Trash2,
  Edit3,
  Check,
  X,
  Download,
} from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import type { OrderStatus, UserRole } from '../types/domain';
import { LOG_SHEET_URL, isSupabaseConfigured } from '../lib/supabase';
import { downloadCsv, formatARS, formatAuthorDisplay, formatDateShort, formatDateTime } from '../utils/format';

export function AdminView() {
  const currentUser = useGestionStore((s) => s.currentUser);
  const users = useGestionStore((s) => s.users);
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const orders = useGestionStore((s) => s.orders);
  const issuedQuotes = useGestionStore((s) => s.issuedQuotes);
  const movements = useGestionStore((s) => s.movements);
  const syncLogs = useGestionStore((s) => s.syncLogs);
  const priceHistory = useGestionStore((s) => s.priceHistory);

  const addAuthorizedUser = useGestionStore((s) => s.addAuthorizedUser);
  const updateAuthorizedUser = useGestionStore((s) => s.updateAuthorizedUser);
  const triggerManualSync = useGestionStore((s) => s.triggerManualSync);
  const deleteBook = useGestionStore((s) => s.deleteBook);
  const deleteLocation = useGestionStore((s) => s.deleteLocation);
  const deleteOrder = useGestionStore((s) => s.deleteOrder);
  const deleteIssuedQuote = useGestionStore((s) => s.deleteIssuedQuote);
  const updateOrderDetails = useGestionStore((s) => s.updateOrderDetails);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operador');
  const [mgmtTab, setMgmtTab] = useState<'REMITOS' | 'REPORTE' | 'PRESUPUESTOS' | 'MOVIMIENTOS' | 'LIBRERIAS' | 'TITULOS'>('REMITOS');
  const [reportMonth, setReportMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [reportOrigin, setReportOrigin] = useState('ALL');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editOrderNotes, setEditOrderNotes] = useState('');
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('CONFIRMADO');

  // Filtros del log de stock
  const [logDate, setLogDate] = useState('');
  const [logUser, setLogUser] = useState('ALL');
  const [logLocation, setLogLocation] = useState('ALL');
  const [logBook, setLogBook] = useState('');

  const logUserOptions = useMemo(() => {
    const set = new Set<string>();
    movements.forEach((m) => {
      if (m.userEmail) set.add(m.userEmail);
    });
    return Array.from(set).sort();
  }, [movements]);

  const filteredMovements = useMemo(() => {
    const q = logBook.trim().toLowerCase();
    return movements.filter((m) => {
      if (logDate && !m.date.startsWith(logDate)) return false;
      if (logUser !== 'ALL' && m.userEmail !== logUser) return false;
      if (logLocation !== 'ALL') {
        if (m.toLocationId !== logLocation && m.fromLocationId !== logLocation) return false;
      }
      if (q) {
        const hit =
          m.bookTitle.toLowerCase().includes(q) ||
          (m.isbn || '').toLowerCase().includes(q) ||
          (m.note || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [movements, logDate, logUser, logLocation, logBook]);

  const filteredReportOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status !== 'LIQUIDADO') return false;
      if (reportMonth && !o.date.startsWith(reportMonth)) return false;
      if (reportOrigin === 'STORE') return o.channel === 'STORE';
      if (reportOrigin !== 'ALL') return o.locationId === reportOrigin;
      return true;
    });
  }, [orders, reportMonth, reportOrigin]);

  const reportSummary = useMemo(() => {
    const units = filteredReportOrders.reduce((s, o) => s + o.totalUnits, 0);
    const pvp = filteredReportOrders.reduce((s, o) => s + o.pvpTotal, 0);
    const bookstore = filteredReportOrders.reduce((s, o) => s + o.bookstoreTotal, 0);
    const nexo = filteredReportOrders.reduce((s, o) => s + o.nexoTotal, 0);
    const author = filteredReportOrders.reduce((s, o) => s + o.authorTotal, 0);
    const byOrigin = new Map<
      string,
      { name: string; channel: string; units: number; pvp: number; bookstore: number; nexo: number; author: number }
    >();
    const byAuthor = new Map<string, { author: string; units: number; amount: number }>();

    for (const o of filteredReportOrders) {
      const key = o.channel === 'STORE' ? 'store' : o.locationId;
      const cur = byOrigin.get(key) || {
        name: o.locationName,
        channel: o.channel,
        units: 0,
        pvp: 0,
        bookstore: 0,
        nexo: 0,
        author: 0,
      };
      cur.units += o.totalUnits;
      cur.pvp += o.pvpTotal;
      cur.bookstore += o.bookstoreTotal;
      cur.nexo += o.nexoTotal;
      cur.author += o.authorTotal;
      byOrigin.set(key, cur);

      for (const it of o.items) {
        const aLabel = formatAuthorDisplay(it.author, it.type);
        const aCur = byAuthor.get(aLabel) || { author: aLabel, units: 0, amount: 0 };
        aCur.units += it.quantity;
        aCur.amount += it.authorAmount;
        byAuthor.set(aLabel, aCur);
      }
    }

    return {
      units,
      pvp,
      bookstore,
      nexo,
      author,
      toReceive: pvp - bookstore,
      origins: Array.from(byOrigin.values()).sort((a, b) => b.pvp - a.pvp),
      authors: Array.from(byAuthor.values()).sort((a, b) => b.amount - a.amount),
    };
  }, [filteredReportOrders]);

  const handleExportReportCsv = () => {
    downloadCsv(
      `nexo-reporte-ventas-${reportMonth || 'todo'}.csv`,
      ['FECHA', 'N°', 'ORIGEN', 'CANAL', 'UNIDADES', 'PVP_TOTAL', 'COMISIÓN_LIB', 'RECIBIDO', 'NEXO', 'AUTOR'],
      filteredReportOrders.map((o) => [
        formatDateShort(o.date),
        o.number,
        o.locationName,
        o.channel,
        o.totalUnits,
        o.pvpTotal,
        o.bookstoreTotal,
        o.pvpTotal - o.bookstoreTotal,
        o.nexoTotal,
        o.authorTotal,
      ])
    );
  };

  const handleExportMovementsCsv = () => {
    downloadCsv(
      'nexo-log-stock.csv',
      ['FECHA', 'LIBRO', 'ISBN', 'TIPO', 'UBICACIÓN', 'CAMBIO', 'USUARIO', 'NOTA'],
      filteredMovements.map((m) => {
        const locId = m.toLocationId || m.fromLocationId;
        const locName = locations.find((l) => l.id === locId)?.name || 'Depósito Nexo';
        return [
          formatDateTime(m.date),
          m.bookTitle,
          m.isbn || '',
          m.type,
          locName,
          m.quantity,
          m.userEmail || 'sistema',
          m.note || '',
        ];
      })
    );
  };

  if (currentUser?.role !== 'admin') {
    return (
      <div className="nexo-card p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 mx-auto text-[#901D78]" />
        <h2 className="font-display text-lg font-bold">Sección exclusiva para Administrador</h2>
        <p className="text-sm text-[#5A5A66]">
          Tu cuenta tiene rol de <strong>Operador</strong>. Pedile al administrador si necesitás cambiar permisos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Gestión de usuarios */}
      <div className="nexo-card p-4 sm:p-5 space-y-4">
        <div>
          <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
            Lista blanca (Allowlist) + Roles
          </div>
          <h2 className="font-display text-xl font-bold text-[#0D0D0F] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            Usuarios y permisos de Google
          </h2>
          <p className="text-xs text-[#5A5A66] mt-0.5">
            Solo las cuentas activas de esta lista pueden acceder con su cuenta de Google.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="correo@gmail.com"
            className="sm:col-span-5 nexo-input px-3 py-2 text-sm"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre"
            className="sm:col-span-3 nexo-input px-3 py-2 text-sm"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className="sm:col-span-2 nexo-input px-2.5 py-2 text-sm"
          >
            <option value="operador">Operador</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="button"
            onClick={() => {
              addAuthorizedUser(newEmail, newName, newRole);
              setNewEmail('');
              setNewName('');
            }}
            className="sm:col-span-2 nexo-btn nexo-btn-primary px-3 py-2 text-xs flex items-center justify-center gap-1"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Dar acceso
          </button>
        </div>

        <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-white"
            >
              <div>
                <div className="font-bold text-sm text-[#0D0D0F] flex items-center gap-2">
                  {u.name}
                  <span
                    className={`font-mono-nexo text-[9px] uppercase px-1.5 py-0.5 rounded border border-[#0D0D0F] ${
                      u.active ? 'bg-[#F5D000]' : 'bg-[#EAE5D7] text-[#5A5A66]'
                    }`}
                  >
                    {u.active ? 'Activo' : 'Revocado'}
                  </span>
                </div>
                <div className="font-mono-nexo text-[11px] text-[#5A5A66]">{u.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={u.role}
                  disabled={u.id === currentUser.id}
                  onChange={(e) => updateAuthorizedUser(u.id, { role: e.target.value as UserRole })}
                  className="nexo-input px-2.5 py-1 text-xs font-mono-nexo"
                >
                  <option value="admin">Admin</option>
                  <option value="operador">Operador</option>
                </select>
                <button
                  type="button"
                  disabled={u.id === currentUser.id}
                  onClick={() => updateAuthorizedUser(u.id, { active: !u.active })}
                  className={`nexo-btn px-3 py-1 text-xs ${
                    u.active ? 'bg-white text-[#901D78]' : 'nexo-btn-primary'
                  }`}
                >
                  {u.active ? 'Quitar acceso' : 'Reactivar'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Gestión de registros (Solo Admin) */}
      <div className="nexo-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
              Control de administrador
            </div>
            <h3 className="font-display text-lg font-bold text-[#0D0D0F]">
              Eliminar o modificar registros
            </h3>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 flex-nowrap -mx-1 px-1">
            {([
              { id: 'REMITOS', label: `Remitos (${orders.length})` },
              { id: 'REPORTE', label: 'Reporte Mensual' },
              { id: 'PRESUPUESTOS', label: `Presupuestos (${issuedQuotes.length})` },
              { id: 'MOVIMIENTOS', label: `Log Stock (${movements.length})` },
              { id: 'LIBRERIAS', label: `Librerías (${locations.filter((l) => !l.isDepot).length})` },
              { id: 'TITULOS', label: `Títulos (${books.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMgmtTab(t.id)}
                className={`nexo-btn px-3 py-1.5 text-xs whitespace-nowrap shrink-0 ${
                  mgmtTab === t.id ? 'nexo-btn-primary' : 'bg-white text-[#0D0D0F]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {mgmtTab === 'REMITOS' && (
          <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-80 overflow-y-auto">
            {orders.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#5A5A66]">No hay remitos emitidos.</div>
            ) : (
              orders.map((ord) => (
                <div key={ord.id} className="p-3 bg-white flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#0D0D0F]">
                        <span className="font-mono-nexo text-[#901D78]">{ord.number}</span> · {ord.locationName} ·{' '}
                        {formatARS(ord.pvpTotal)}
                      </div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66] mt-0.5">
                        {formatDateShort(ord.date)} · {ord.status} · Emitido por: {ord.createdBy || 'Sistema'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOrderId(ord.id);
                          setEditOrderNotes(ord.notes || '');
                          setEditOrderStatus(ord.status);
                        }}
                        className="nexo-icon-btn p-1.5"
                        title="Modificar remito"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`¿Eliminar el remito ${ord.number} (${ord.locationName})?`)) {
                            deleteOrder(ord.id);
                          }
                        }}
                        className="nexo-icon-btn p-1.5 hover:!bg-red-600"
                        title="Eliminar remito"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {editingOrderId === ord.id && (
                    <div className="p-2.5 rounded-[8px] bg-[#F4F1E8] border border-[#0D0D0F] flex flex-col sm:flex-row gap-2">
                      <select
                        value={editOrderStatus}
                        onChange={(e) => setEditOrderStatus(e.target.value as OrderStatus)}
                        className="nexo-input px-2 py-1 text-xs font-mono-nexo"
                      >
                        <option value="BORRADOR">BORRADOR</option>
                        <option value="CONFIRMADO">CONFIRMADO</option>
                        <option value="DESPACHADO">DESPACHADO</option>
                        <option value="LIQUIDADO">LIQUIDADO</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                      <input
                        value={editOrderNotes}
                        onChange={(e) => setEditOrderNotes(e.target.value)}
                        placeholder="Notas del remito..."
                        className="flex-1 nexo-input px-2.5 py-1 text-xs"
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            updateOrderDetails(ord.id, { status: editOrderStatus, notes: editOrderNotes });
                            setEditingOrderId(null);
                          }}
                          className="nexo-btn nexo-btn-primary px-2.5 py-1 text-xs inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOrderId(null)}
                          className="nexo-icon-btn p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {mgmtTab === 'REPORTE' && (
          <div className="space-y-4">
            <div className="p-3 rounded-[10px] bg-[#F4F1E8] border-2 border-[#0D0D0F] grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Mes del reporte
                </label>
                <input
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  className="w-full nexo-input px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Librería / Canal
                </label>
                <select
                  value={reportOrigin}
                  onChange={(e) => setReportOrigin(e.target.value)}
                  className="w-full nexo-input px-2.5 py-1.5 text-xs"
                >
                  <option value="ALL">Todas (Librerías + Store)</option>
                  <option value="STORE">Solo nexoliterario.store (50/50)</option>
                  {locations
                    .filter((l) => !l.isDepot)
                    .map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleExportReportCsv}
                className="nexo-btn nexo-btn-primary px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar reporte CSV
              </button>
            </div>

            {/* KPIs mensuales */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="p-3 rounded-[10px] bg-white border-2 border-[#0D0D0F]">
                <div className="font-mono-nexo text-[9px] uppercase text-[#5A5A66]">Ejemplares</div>
                <div className="font-display text-xl font-bold">{reportSummary.units}</div>
              </div>
              <div className="p-3 rounded-[10px] bg-white border-2 border-[#0D0D0F]">
                <div className="font-mono-nexo text-[9px] uppercase text-[#5A5A66]">PVP Total</div>
                <div className="font-display text-lg font-bold">{formatARS(reportSummary.pvp)}</div>
              </div>
              <div className="p-3 rounded-[10px] bg-white border-2 border-[#0D0D0F]">
                <div className="font-mono-nexo text-[9px] uppercase text-[#5A5A66]">Comisión Lib.</div>
                <div className="font-display text-lg font-bold text-[#5A5A66]">
                  {formatARS(reportSummary.bookstore)}
                </div>
              </div>
              <div className="p-3 rounded-[10px] bg-[#901D78] text-white border-2 border-[#0D0D0F]">
                <div className="font-mono-nexo text-[9px] uppercase text-[#F5D000]">Ganancia Nexo</div>
                <div className="font-display text-lg font-bold">{formatARS(reportSummary.nexo)}</div>
              </div>
              <div className="p-3 rounded-[10px] bg-[#0D0D0F] text-white border-2 border-[#0D0D0F]">
                <div className="font-mono-nexo text-[9px] uppercase text-[#F5D000]">A rendir Autores</div>
                <div className="font-display text-lg font-bold">{formatARS(reportSummary.author)}</div>
              </div>
            </div>

            {/* Tabla por librería / Store */}
            <div className="border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden">
              <div className="bg-[#0D0D0F] text-white px-3.5 py-2 font-mono-nexo text-[10px] uppercase">
                Desglose por librería / Store
              </div>
              {reportSummary.origins.length === 0 ? (
                <div className="p-5 text-center text-xs text-[#5A5A66] bg-white">
                  No hay ventas liquidadas en {reportMonth || 'este período'}.
                </div>
              ) : (
                <div className="overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b-2 border-[#0D0D0F] bg-[#F4F1E8] font-mono-nexo text-[10px] uppercase">
                        <th className="py-2 px-3">Origen</th>
                        <th className="py-2 px-2 text-center">Unid.</th>
                        <th className="py-2 px-2 text-right">PVP</th>
                        <th className="py-2 px-2 text-right">Comisión</th>
                        <th className="py-2 px-2 text-right">Nexo</th>
                        <th className="py-2 px-3 text-right">Autores</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0D0D0F]/10">
                      {reportSummary.origins.map((r) => (
                        <tr key={r.name}>
                          <td className="py-2 px-3 font-bold">
                            {r.name}{' '}
                            <span className="font-mono-nexo text-[9px] text-[#901D78]">
                              {r.channel === 'STORE' ? '(Store)' : '(Lib.)'}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono-nexo">{r.units}</td>
                          <td className="py-2 px-2 text-right font-mono-nexo">{formatARS(r.pvp)}</td>
                          <td className="py-2 px-2 text-right font-mono-nexo text-[#5A5A66]">
                            {formatARS(r.bookstore)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-nexo font-bold text-[#901D78]">
                            {formatARS(r.nexo)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-nexo font-bold">
                            {formatARS(r.author)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Resumen mensual a rendir por autor */}
            {reportSummary.authors.length > 0 && (
              <div className="border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden bg-white">
                <div className="bg-[#F7EAF4] px-3.5 py-2 border-b border-[#0D0D0F] font-mono-nexo text-[10px] uppercase font-bold text-[#901D78]">
                  A rendir a cada autor en {reportMonth || 'el período'}
                </div>
                <div className="divide-y divide-[#0D0D0F]/10 max-h-60 overflow-y-auto">
                  {reportSummary.authors.map((a) => (
                    <div key={a.author} className="px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="font-bold">
                        {a.author} <span className="font-normal text-[#5A5A66]">({a.units} u.)</span>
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
        )}

        {mgmtTab === 'PRESUPUESTOS' && (
          <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-96 overflow-y-auto">
            {issuedQuotes.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#5A5A66]">
                Todavía no se emitieron presupuestos.
              </div>
            ) : (
              issuedQuotes.map((q) => (
                <div key={q.id} className="p-3.5 bg-white space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#0D0D0F] flex items-center gap-2 flex-wrap">
                        <span>{q.authorName}</span>
                        {q.bookTitle && (
                          <span className="font-normal text-[#5A5A66]">· {q.bookTitle}</span>
                        )}
                        <span className="font-mono-nexo text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#F5D000] border border-[#0D0D0F]">
                          PLAN {q.tier}
                        </span>
                      </div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66] mt-0.5">
                        {formatDateTime(q.date)} · Validez {q.validityDays} días · Emitido por:{' '}
                        <strong className="text-[#0D0D0F]">{q.createdBy}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Eliminar el presupuesto de "${q.authorName}"?`)) {
                          deleteIssuedQuote(q.id);
                        }
                      }}
                      className="nexo-icon-btn p-1.5 hover:!bg-red-600 shrink-0"
                      title="Eliminar registro"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="p-2 rounded-[6px] bg-[#F4F1E8] border border-[#0D0D0F]/15 space-y-1">
                      <div className="font-mono-nexo text-[9px] uppercase font-bold text-[#901D78]">
                        Edición y servicios
                      </div>
                      {q.editionItems.map((it, idx) => (
                        <div key={idx} className="flex justify-between gap-2">
                          <span className="truncate">{it.title}</span>
                          <span className="font-mono-nexo font-bold shrink-0">
                            {it.price > 0 ? formatARS(it.price) : 'Incluido'}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between gap-2 pt-1 border-t border-[#0D0D0F]/15 font-bold">
                        <span>Total edición</span>
                        <span className="font-mono-nexo text-[#901D78]">{formatARS(q.editionTotal)}</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-[6px] bg-[#F7EAF4] border border-[#901D78]/25 space-y-1">
                      <div className="font-mono-nexo text-[9px] uppercase font-bold text-[#901D78]">
                        Impresión (estimado)
                      </div>
                      {q.printItems.length === 0 ? (
                        <div className="text-[#5A5A66]">Sin tirada incluida</div>
                      ) : (
                        q.printItems.map((it, idx) => (
                          <div key={idx} className="flex justify-between gap-2">
                            <span className="truncate">{it.title}</span>
                            <span className="font-mono-nexo font-bold shrink-0">
                              {it.price > 0 ? formatARS(it.price) : 'A cotizar'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  {q.notes && (
                    <div className="text-[11px] text-[#5A5A66] italic">Notas: {q.notes}</div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {mgmtTab === 'MOVIMIENTOS' && (
          <div className="space-y-3">
            {/* Barra de filtros */}
            <div className="p-3 rounded-[10px] bg-[#F4F1E8] border-2 border-[#0D0D0F] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="nexo-input px-2.5 py-1.5 text-xs"
                title="Filtrar por fecha"
              />
              <select
                value={logUser}
                onChange={(e) => setLogUser(e.target.value)}
                className="nexo-input px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Todos los usuarios</option>
                {logUserOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <select
                value={logLocation}
                onChange={(e) => setLogLocation(e.target.value)}
                className="nexo-input px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Todas las ubicaciones</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              <input
                value={logBook}
                onChange={(e) => setLogBook(e.target.value)}
                placeholder="Buscar libro o ISBN..."
                className="nexo-input px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLogDate('');
                    setLogUser('ALL');
                    setLogLocation('ALL');
                    setLogBook('');
                  }}
                  className="flex-1 nexo-btn bg-white px-2 py-1.5 text-xs"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={handleExportMovementsCsv}
                  className="nexo-btn nexo-btn-primary px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                  title="Exportar resultados a CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>

            <div className="text-[11px] font-mono-nexo text-[#5A5A66]">
              Mostrando <strong>{filteredMovements.length}</strong> de {movements.length} movimientos
            </div>

            <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-96 overflow-y-auto">
              {filteredMovements.length === 0 ? (
                <div className="p-5 text-center text-xs text-[#5A5A66]">
                  No hay movimientos que coincidan con esos filtros.
                </div>
              ) : (
                filteredMovements.map((m) => {
                  const locId = m.toLocationId || m.fromLocationId;
                  const locName = locations.find((l) => l.id === locId)?.name || 'Depósito Nexo';
                  const isPos = m.quantity > 0;
                  return (
                    <div key={m.id} className="p-3 bg-white flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[#0D0D0F] truncate">
                          {m.bookTitle}{' '}
                          <span className="font-mono-nexo text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#F4F1E8] border border-[#0D0D0F]/20">
                            {m.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5A5A66] mt-0.5">
                          <strong className="text-[#901D78]">{locName}</strong>
                          {m.note ? ` · ${m.note}` : ''}
                        </div>
                        <div className="font-mono-nexo text-[10px] text-[#5A5A66] mt-0.5">
                          {formatDateTime(m.date)} · Por:{' '}
                          <strong className="text-[#0D0D0F]">{m.userEmail || 'sistema'}</strong>
                        </div>
                      </div>
                      <span
                        className={`font-mono-nexo font-bold text-xs px-2 py-1 rounded border shrink-0 ${
                          isPos
                            ? 'bg-[#F7EAF4] text-[#901D78] border-[#901D78]'
                            : 'bg-[#F5D000]/30 text-[#0D0D0F] border-[#0D0D0F]'
                        }`}
                      >
                        {isPos ? `+${m.quantity}` : m.quantity} u.
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {mgmtTab === 'LIBRERIAS' && (
          <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-80 overflow-y-auto">
            {locations.filter((l) => !l.isDepot).length === 0 ? (
              <div className="p-5 text-center text-xs text-[#5A5A66]">No hay librerías cargadas.</div>
            ) : (
              locations
                .filter((l) => !l.isDepot)
                .map((loc) => (
                  <div key={loc.id} className="p-3 bg-white flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#0D0D0F] truncate">{loc.name}</div>
                      <div className="font-mono-nexo text-[10px] text-[#5A5A66] truncate">
                        {loc.contactName || 'Sin contacto'} · {loc.defaultSplit.bookstorePct}/{loc.defaultSplit.nexoPct}/{loc.defaultSplit.authorPct}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Eliminar la librería "${loc.name}"?`)) {
                          deleteLocation(loc.id);
                        }
                      }}
                      className="nexo-btn bg-white text-red-700 border-red-700 px-2.5 py-1 text-xs inline-flex items-center gap-1 hover:bg-red-600 hover:text-white"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {mgmtTab === 'TITULOS' && (
          <div className="divide-y divide-[#0D0D0F]/10 border-2 border-[#0D0D0F] rounded-[10px] overflow-hidden max-h-80 overflow-y-auto">
            {books.map((book) => (
              <div key={book.id} className="p-3 bg-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-xs text-[#0D0D0F] truncate">{book.title}</div>
                  <div className="font-mono-nexo text-[10px] text-[#5A5A66] truncate">
                    {formatAuthorDisplay(book.author, book.type)} · {book.isbn || 'Sin ISBN'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`¿Eliminar el título "${book.title}" del catálogo?`)) {
                      deleteBook(book.id);
                    }
                  }}
                  className="nexo-btn bg-white text-red-700 border-red-700 px-2.5 py-1 text-xs inline-flex items-center gap-1 hover:bg-red-600 hover:text-white shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Centro de sincronización */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="nexo-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-[#0D0D0F]">Google Sheets (En vivo)</h3>
            <a
              href={LOG_SHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="font-mono-nexo text-[11px] text-[#901D78] inline-flex items-center gap-1 hover:underline"
            >
              Abrir hoja <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs text-[#5A5A66]">
            Espejo en vivo con pestañas <code className="font-mono-nexo">Inventario</code>,{' '}
            <code className="font-mono-nexo">Posesion_Por_Libreria</code>,{' '}
            <code className="font-mono-nexo">Pedidos</code> e{' '}
            <code className="font-mono-nexo">Historial_Precios</code>.
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="font-mono-nexo text-[10px] px-2 py-1 rounded border border-[#0D0D0F] bg-[#F4F1E8]">
              Supabase: {isSupabaseConfigured ? 'CONECTADO' : 'MODO LOCAL (.env pendiente)'}
            </span>
            <button
              type="button"
              onClick={() => triggerManualSync('GOOGLE_SHEETS')}
              className="nexo-btn nexo-btn-primary px-3 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sincronizar ahora
            </button>
          </div>
        </div>

        <div className="nexo-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-[#0D0D0F]">SitioSimple (nexoliterario.store)</h3>
            <span className="font-mono-nexo text-[10px] font-bold text-[#901D78]">API + WEBHOOK</span>
          </div>
          <p className="text-xs text-[#5A5A66]">
            Sincroniza <strong>solo STOCK_NEXO</strong> y precios usando el <strong>ISBN</strong> como{' '}
            <strong>Código SKU</strong>. Las ventas web entran vía Webhook con reparto{' '}
            <strong>50% Nexo / 50% Autor</strong>.
          </p>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => triggerManualSync('SITIOSIMPLE')}
              className="nexo-btn nexo-btn-yellow px-3 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sincronizar Store
            </button>
          </div>
        </div>
      </div>

      {/* Logs + Historial de precios */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="nexo-card p-4 space-y-2.5">
          <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#901D78]" />
            Cola y registro de sincronización
          </h3>
          {syncLogs.length === 0 ? (
            <p className="text-xs text-[#5A5A66] py-3">Sin eventos todavía.</p>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {syncLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-2 rounded-[6px] bg-[#F4F1E8] border border-[#0D0D0F]/15 text-xs flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[#0D0D0F]">
                      [{log.target}] {log.action}
                    </div>
                    <div className="text-[11px] text-[#5A5A66]">{log.detail}</div>
                  </div>
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      log.status === 'OK' ? 'text-[#901D78]' : 'text-[#5A5A66]'
                    }`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="nexo-card p-4 space-y-2.5">
          <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#901D78]" />
            Historial de cambios de precio
          </h3>
          {priceHistory.length === 0 ? (
            <p className="text-xs text-[#5A5A66] py-3">Sin cambios de precio registrados.</p>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {priceHistory.slice(0, 20).map((ph) => (
                <div
                  key={ph.id}
                  className="p-2 rounded-[6px] bg-[#F4F1E8] border border-[#0D0D0F]/15 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{ph.bookTitle}</div>
                    <div className="font-mono-nexo text-[10px] text-[#5A5A66]">
                      {formatDateTime(ph.date)} · {ph.userEmail}
                    </div>
                  </div>
                  <div className="font-mono-nexo text-[11px] shrink-0">
                    <span className="line-through text-[#5A5A66]">{formatARS(ph.previousPrice)}</span>{' '}
                    <span className="font-bold text-[#901D78]">{formatARS(ph.newPrice)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
