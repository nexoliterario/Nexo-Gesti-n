import { useState } from 'react';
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
} from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import type { OrderStatus, UserRole } from '../types/domain';
import { GOOGLE_SHEET_URL, isSupabaseConfigured } from '../lib/supabase';
import { formatARS, formatAuthorDisplay, formatDateShort, formatDateTime } from '../utils/format';

export function AdminView() {
  const currentUser = useGestionStore((s) => s.currentUser);
  const users = useGestionStore((s) => s.users);
  const books = useGestionStore((s) => s.books);
  const locations = useGestionStore((s) => s.locations);
  const orders = useGestionStore((s) => s.orders);
  const syncLogs = useGestionStore((s) => s.syncLogs);
  const priceHistory = useGestionStore((s) => s.priceHistory);

  const addAuthorizedUser = useGestionStore((s) => s.addAuthorizedUser);
  const updateAuthorizedUser = useGestionStore((s) => s.updateAuthorizedUser);
  const triggerManualSync = useGestionStore((s) => s.triggerManualSync);
  const deleteBook = useGestionStore((s) => s.deleteBook);
  const deleteLocation = useGestionStore((s) => s.deleteLocation);
  const deleteOrder = useGestionStore((s) => s.deleteOrder);
  const updateOrderDetails = useGestionStore((s) => s.updateOrderDetails);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operador');
  const [mgmtTab, setMgmtTab] = useState<'REMITOS' | 'LIBRERIAS' | 'TITULOS'>('REMITOS');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editOrderNotes, setEditOrderNotes] = useState('');
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('CONFIRMADO');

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
          <div className="flex gap-1.5 flex-wrap">
            {([
              { id: 'REMITOS', label: `Remitos (${orders.length})` },
              { id: 'LIBRERIAS', label: `Librerías (${locations.filter((l) => !l.isDepot).length})` },
              { id: 'TITULOS', label: `Títulos (${books.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMgmtTab(t.id)}
                className={`nexo-btn px-3 py-1.5 text-xs ${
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
              href={GOOGLE_SHEET_URL}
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
