import type { BookType, Order, SplitRule } from '../types/domain';

export function formatAuthorDisplay(author: string | undefined, type: BookType): string {
  const clean = (author || '').trim();
  if (type === 'SOLO DISTRIBUCION') {
    if (!clean || clean.toLowerCase() === 'autor externo') {
      return 'Sin autor cargado (Externo)';
    }
    return clean.toLowerCase().includes('(externo)') ? clean : `${clean} (Externo)`;
  }
  return clean || 'Nexo Editorial';
}

export const DEFAULT_BOOKSTORE_SPLIT: SplitRule = {
  bookstorePct: 30,
  nexoPct: 20,
  authorPct: 50,
};

export const STORE_SPLIT: SplitRule = {
  bookstorePct: 0,
  nexoPct: 50,
  authorPct: 50,
};

export function formatARS(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeSplit(total: number, split: SplitRule) {
  const bookstoreAmount = Math.round((total * split.bookstorePct) / 100);
  const nexoAmount = Math.round((total * split.nexoPct) / 100);
  const authorAmount = total - bookstoreAmount - nexoAmount;
  return { bookstoreAmount, nexoAmount, authorAmount };
}

export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function escapeHtml(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (value: string | number) => {
    const isNum = typeof value === 'number';
    let str = String(value ?? '');
    // Evita inyección de fórmulas en Excel/Sheets sin alterar números negativos
    if (!isNum && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\r\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Abre una ventana de impresión limpia con estética Nexo Editorial para exportar el Remito a PDF.
 */
export function printOrderRemito(order: Order) {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return;
  try {
    win.opener = null;
  } catch {
    // Ignore read-only opener
  }

  const isStore = order.channel === 'STORE';
  const logoUrl = escapeHtml(new URL('nexo-editorial-logo.png', window.location.href).href);
  const safeNumber = escapeHtml(order.number);
  const safeStatus = escapeHtml(order.status);
  const safeLoc = escapeHtml(order.locationName);
  const safeCreator = escapeHtml(order.createdBy || 'Sistema');
  const safeNotes = order.notes ? escapeHtml(order.notes) : '';

  const rowsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #ddd;font-family:monospace;font-size:12px;">${escapeHtml(item.isbn || '—')}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #ddd;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span style="color:#5A5A66;font-size:11px;">${escapeHtml(formatAuthorDisplay(item.author, item.type))} · ${escapeHtml(item.type)}</span>
        </td>
        <td style="padding:8px 10px;border-bottom:1px solid #ddd;text-align:center;">${Number(item.quantity) || 0}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #ddd;text-align:right;">${formatARS(item.unitPrice)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #ddd;text-align:right;font-weight:700;">${formatARS(item.subtotal)}</td>
      </tr>`
    )
    .join('');

  win.document.write(`<!doctype html>
  <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Remito ${safeNumber} — Nexo Gestión</title>
      <style>
        body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1C1C22; margin: 32px; background: #fff; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0D0D0F; padding-bottom: 16px; margin-bottom: 20px; }
        .brand { color: #901D78; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
        .meta { text-align: right; font-size: 12px; color: #5A5A66; }
        .badge { display: inline-block; background: #F5D000; color: #0D0D0F; border: 2px solid #0D0D0F; padding: 3px 10px; font-size: 11px; font-weight: 700; border-radius: 6px; margin-bottom: 6px; }
        .box { background: #F4F1E8; border: 2px solid #0D0D0F; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th { background: #0D0D0F; color: #fff; text-align: left; padding: 8px 10px; font-size: 12px; }
        .totals { margin-left: auto; width: 320px; border: 2px solid #0D0D0F; border-radius: 8px; padding: 12px 16px; background: #F7EAF4; }
        .totals-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
        .totals-main { border-top: 2px solid #0D0D0F; margin-top: 6px; padding-top: 8px; font-weight: 800; font-size: 16px; }
        .sign { display: flex; justify-content: space-between; margin-top: 56px; font-size: 12px; color: #5A5A66; }
        .sign-line { width: 220px; border-top: 1px solid #0D0D0F; padding-top: 6px; text-align: center; }
        @media print { button { display: none; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <img src="${logoUrl}" alt="Nexo Editorial" style="height:44px;width:auto;display:block;filter:brightness(0);margin-bottom:6px;" />
          <div style="font-size:12px;color:#5A5A66;">Nexo Gestión · Remito de ${isStore ? 'Venta Online (Store)' : 'Consignación a Librería'}</div>
        </div>
        <div class="meta">
          <div class="badge">${safeNumber}</div><br/>
          Fecha: ${escapeHtml(formatDateShort(order.date))}<br/>
          Estado: <strong>${safeStatus}</strong>
        </div>
      </div>

      <div class="box">
        <strong>Destino / Canal:</strong> ${safeLoc}<br/>
        <strong>Emitido por:</strong> ${safeCreator}<br/>
        <strong>Condición comercial:</strong> ${
          isStore
            ? `Venta directa nexoliterario.store (${order.split.nexoPct}% Nexo · ${order.split.authorPct}% Autor)`
            : `Consignación (${order.split.bookstorePct}% Librería · ${order.split.nexoPct}% Nexo · ${order.split.authorPct}% Autor)`
        }
        ${safeNotes ? `<br/><strong>Notas:</strong> ${safeNotes}` : ''}
      </div>

      <table>
        <thead>
          <tr>
            <th>ISBN</th>
            <th>Título / Autor</th>
            <th style="text-align:center;">Cant.</th>
            <th style="text-align:right;">PVP Unit.</th>
            <th style="text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="totals">
        <div class="totals-row"><span>Ejemplares totales</span><strong>${order.totalUnits}</strong></div>
        <div class="totals-row"><span>Librería (${order.split.bookstorePct}%)</span><span>${formatARS(order.bookstoreTotal)}</span></div>
        <div class="totals-row"><span>Nexo (${order.split.nexoPct}%)</span><span>${formatARS(order.nexoTotal)}</span></div>
        <div class="totals-row"><span>A rendir Autor (${order.split.authorPct}%)</span><span>${formatARS(order.authorTotal)}</span></div>
        <div class="totals-row totals-main"><span>PVP Total</span><span>${formatARS(order.pvpTotal)}</span></div>
      </div>

      <div class="sign">
        <div class="sign-line">Entrega · Nexo Editorial</div>
        <div class="sign-line">Recibe conforme · ${safeLoc}</div>
      </div>

      <script>
        window.onload = () => {
          const imgs = Array.from(document.images);
          Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })))
            .then(() => setTimeout(() => window.print(), 200));
        };
      </script>
    </body>
  </html>`);
  win.document.close();
}

export function playScanBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = success ? 880 : 240;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.09 : 0.22));
  } catch {
    // Ignore audio errors on restricted devices
  }
}
