import { useMemo, useState } from 'react';
import { FileText, Printer, Plus, Trash2, RotateCcw } from 'lucide-react';
import { formatARS, formatDateShort } from '../utils/format';

interface QuoteItem {
  id: string;
  title: string;
  description: string;
  price: number;
  enabled: boolean;
}

const DEFAULT_EDITION_ITEMS: QuoteItem[] = [
  {
    id: 'edicion-correccion',
    title: 'Edición y Corrección Ortotipográfica y de Estilo',
    description: '',
    price: 200000,
    enabled: true,
  },
  {
    id: 'maqueta-fisica',
    title: 'Maqueta física',
    description: '',
    price: 120000,
    enabled: true,
  },
  {
    id: 'diseno-portada',
    title: 'Diseño de portada',
    description:
      'Incluye maquetación de portada, contraportada y solapas, con archivos aparte para las zonas con relieve para enviar a impresión.',
    price: 75000,
    enabled: true,
  },
  {
    id: 'isbn-legales',
    title: 'Registro de ISBN y legales',
    description: '',
    price: 40000,
    enabled: true,
  },
];

const DEFAULT_PRINT_SPEC =
  'Libro de 14 x 21 cm, con papel ahuesado de 80 gr, encuadernado tapa blanda premium con solapas full color, laminado mate con laca con relieve sectorizado.';

const DEFAULT_PRINT_ITEMS: QuoteItem[] = [
  {
    id: 'imp-50',
    title: 'IMPRESIÓN 50 EJEMPLARES',
    description: `(Precio estimado, el precio final se saca cuando se tiene la maqueta finalizada con la cantidad de páginas finales): ${DEFAULT_PRINT_SPEC}`,
    price: 390000,
    enabled: true,
  },
  {
    id: 'imp-100',
    title: 'IMPRESIÓN 100 EJEMPLARES',
    description: `(Precio estimado, el precio final se saca cuando se tiene la maqueta finalizada con la cantidad de páginas finales): ${DEFAULT_PRINT_SPEC}`,
    price: 680000,
    enabled: true,
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openQuotePrintWindow(params: {
  authorName: string;
  bookTitle: string;
  quoteDate: string;
  validityDays: number;
  notes: string;
  editionItems: QuoteItem[];
  printItems: QuoteItem[];
  editionTotal: number;
}) {
  const win = window.open('', '_blank', 'width=920,height=780');
  if (!win) return;

  const logoUrl = new URL('nexo-editorial-logo.png', window.location.href).href;
  const headerTitle = `PRESUPUESTO ${params.authorName.trim().toUpperCase() || 'AUTOR'}`;
  const formattedDate = formatDateShort(params.quoteDate);

  const bannerHtml = `
    <div class="banner">
      <img src="${logoUrl}" alt="Nexo Editorial" class="logo" />
    </div>
    <div class="title-block">
      <h1>${escapeHtml(headerTitle)}</h1>
      ${
        params.bookTitle.trim()
          ? `<div class="subtitle">Obra: <strong>${escapeHtml(params.bookTitle.trim())}</strong> · ${formattedDate}</div>`
          : `<div class="subtitle">Fecha de emisión: ${formattedDate}</div>`
      }
    </div>
  `;

  const footerHtml = `
    <div class="footer">
      Este presupuesto tiene una validez de <strong>${params.validityDays} días</strong><br/>
      desde la fecha de entrega al cliente.
    </div>
  `;

  const editionRows = params.editionItems
    .filter((i) => i.enabled)
    .map(
      (i) => `
      <tr>
        <td class="col-item">
          <div class="item-title">${escapeHtml(i.title)}</div>
          ${i.description.trim() ? `<div class="item-desc">${escapeHtml(i.description.trim())}</div>` : ''}
        </td>
        <td class="col-price">${formatARS(i.price)}</td>
      </tr>`
    )
    .join('');

  const printRows = params.printItems
    .filter((i) => i.enabled)
    .map(
      (i) => `
      <tr>
        <td class="col-item">
          <div class="item-title">${escapeHtml(i.title)}</div>
          ${i.description.trim() ? `<div class="item-desc">${escapeHtml(i.description.trim())}</div>` : ''}
        </td>
        <td class="col-price">
          <div>${formatARS(i.price)}</div>
          <div class="combo">Total c/ edición: ${formatARS(params.editionTotal + i.price)}</div>
        </td>
      </tr>`
    )
    .join('');

  const hasPrintPage = params.printItems.some((i) => i.enabled);

  win.document.write(`<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(headerTitle)} — Nexo Editorial</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
    <style>
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 0;
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        color: #1C1C22;
        background: #FFFFFF;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .page {
        width: 210mm;
        min-height: 297mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        position: relative;
        background: #FFFFFF;
      }
      .page-break { page-break-after: always; }
      .banner {
        background: #901D78;
        background-image: repeating-linear-gradient(
          125deg,
          rgba(255, 255, 255, 0.08) 0px,
          rgba(255, 255, 255, 0.08) 3px,
          transparent 3px,
          transparent 56px
        );
        padding: 26mm 20mm 16mm;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .logo {
        height: 36mm;
        width: auto;
        display: block;
      }
      .content {
        padding: 12mm 16mm 0;
        flex: 1;
      }
      .title-block {
        text-align: center;
        margin-bottom: 10mm;
      }
      h1 {
        font-family: 'Space Grotesk', sans-serif;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
        margin: 0;
        color: #0D0D0F;
      }
      .subtitle {
        font-size: 12px;
        color: #5A5A66;
        margin-top: 4px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        border: 2px solid #0D0D0F;
        margin-bottom: 10mm;
      }
      th {
        background: #3B182E;
        color: #FFFFFF;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        padding: 12px 16px;
        border: 2px solid #0D0D0F;
        text-align: center;
      }
      td {
        border: 2px solid #0D0D0F;
        padding: 16px 18px;
        vertical-align: middle;
      }
      .col-item {
        width: 54%;
        background: #9B3C82;
        color: #0D0D0F;
        text-align: center;
      }
      .item-title {
        font-family: 'Space Grotesk', sans-serif;
        font-weight: 700;
        font-size: 14px;
        line-height: 1.3;
        color: #FFFFFF;
      }
      .item-desc {
        margin-top: 6px;
        font-size: 12px;
        line-height: 1.45;
        color: #F7EAF4;
        font-weight: 500;
      }
      .col-price {
        width: 46%;
        background: #FFFFFF;
        color: #0D0D0F;
        text-align: center;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 20px;
        font-weight: 700;
      }
      .combo {
        font-size: 11px;
        color: #5A5A66;
        font-family: 'Plus Jakarta Sans', sans-serif;
        font-weight: 600;
        margin-top: 4px;
      }
      tr.total-row .col-item {
        background: #6D145B;
        color: #FFFFFF;
      }
      tr.total-row .col-price {
        background: #F4F1E8;
        font-size: 22px;
        color: #0D0D0F;
      }
      .notes {
        border: 2px solid #0D0D0F;
        background: #F4F1E8;
        border-radius: 8px;
        padding: 12px 16px;
        font-size: 12px;
        line-height: 1.5;
        color: #1C1C22;
      }
      .footer {
        padding: 10mm 16mm 14mm;
        text-align: center;
        font-size: 13px;
        font-weight: 600;
        color: #0D0D0F;
        line-height: 1.45;
      }
    </style>
  </head>
  <body>
    <!-- PÁGINA 1: EDICIÓN FÍSICA -->
    <div class="page ${hasPrintPage ? 'page-break' : ''}">
      <div>
        ${bannerHtml.split('<div class="title-block">')[0]}
        <div class="content">
          <div class="title-block">${bannerHtml.split('<div class="title-block">')[1]}
          <table>
            <thead>
              <tr>
                <th>ITEMS CONTEMPLADOS</th>
                <th>PRECIO</th>
              </tr>
            </thead>
            <tbody>
              ${editionRows}
              <tr class="total-row">
                <td class="col-item">
                  <div class="item-title" style="color:#F5D000;">PRECIO FINAL EDICIÓN FÍSICO</div>
                </td>
                <td class="col-price">${formatARS(params.editionTotal)}</td>
              </tr>
            </tbody>
          </table>
          ${
            params.notes.trim()
              ? `<div class="notes"><strong>Observaciones:</strong> ${escapeHtml(params.notes.trim())}</div>`
              : ''
          }
        </div>
      </div>
      ${footerHtml}
    </div>

    ${
      hasPrintPage
        ? `
    <!-- PÁGINA 2: OPCIONES DE IMPRESIÓN -->
    <div class="page">
      <div>
        ${bannerHtml.split('<div class="title-block">')[0]}
        <div class="content">
          <div class="title-block">${bannerHtml.split('<div class="title-block">')[1]}
          <table>
            <thead>
              <tr>
                <th>ITEMS CONTEMPLADOS</th>
                <th>PRECIO</th>
              </tr>
            </thead>
            <tbody>
              ${printRows}
            </tbody>
          </table>
          <div class="notes">
            <strong>Nota sobre impresión:</strong> Los valores de tirada son estimativos y se confirman al cerrar la maqueta final con la cantidad exacta de páginas.
          </div>
        </div>
      </div>
      ${footerHtml}
    </div>`
        : ''
    }

    <script>
      window.onload = () => {
        const imgs = Array.from(document.images);
        Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })))
          .then(() => setTimeout(() => window.print(), 250));
      };
    </script>
  </body>
</html>`);
  win.document.close();
}

export function QuotesView() {
  const [authorName, setAuthorName] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [quoteDate, setQuoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [validityDays, setValidityDays] = useState(20);
  const [notes, setNotes] = useState('');

  const [editionItems, setEditionItems] = useState<QuoteItem[]>(DEFAULT_EDITION_ITEMS);
  const [printItems, setPrintItems] = useState<QuoteItem[]>(DEFAULT_PRINT_ITEMS);

  const editionTotal = useMemo(
    () => editionItems.filter((i) => i.enabled).reduce((s, i) => s + (Number(i.price) || 0), 0),
    [editionItems]
  );

  const updateItem = (
    list: QuoteItem[],
    setter: (next: QuoteItem[]) => void,
    id: string,
    patch: Partial<QuoteItem>
  ) => {
    setter(list.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const addItem = (setter: React.Dispatch<React.SetStateAction<QuoteItem[]>>, isPrint: boolean) => {
    setter((prev) => [
      ...prev,
      {
        id: `${isPrint ? 'imp' : 'item'}-${Date.now()}`,
        title: isPrint ? 'IMPRESIÓN 200 EJEMPLARES' : 'Nuevo ítem',
        description: isPrint
          ? `(Precio estimado): ${DEFAULT_PRINT_SPEC}`
          : '',
        price: 0,
        enabled: true,
      },
    ]);
  };

  const removeItem = (setter: React.Dispatch<React.SetStateAction<QuoteItem[]>>, id: string) => {
    setter((prev) => prev.filter((it) => it.id !== id));
  };

  const handleReset = () => {
    setEditionItems(DEFAULT_EDITION_ITEMS);
    setPrintItems(DEFAULT_PRINT_ITEMS);
    setValidityDays(20);
    setNotes('');
  };

  const handleGeneratePdf = () => {
    openQuotePrintWindow({
      authorName,
      bookTitle,
      quoteDate,
      validityDays,
      notes,
      editionItems,
      printItems,
      editionTotal,
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="nexo-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
            Generador de PDF estilizado · Nexo Editorial
          </div>
          <h2 className="font-display text-xl font-bold text-[#0D0D0F] flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Presupuestos de edición
          </h2>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleReset}
            className="nexo-btn bg-white px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar valores base
          </button>
          <button
            type="button"
            onClick={handleGeneratePdf}
            className="nexo-btn nexo-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Emitir PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {/* Datos del autor */}
          <div className="nexo-card p-4 sm:p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#0D0D0F]">Datos del presupuesto</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Nombre del autor / cliente *
                </label>
                <input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Ej: Amabel Urriola"
                  className="w-full nexo-input px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Título de la obra (opcional)
                </label>
                <input
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="Ej: Nuevos relatos..."
                  className="w-full nexo-input px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Fecha de emisión
                </label>
                <input
                  type="date"
                  value={quoteDate}
                  onChange={(e) => setQuoteDate(e.target.value)}
                  className="w-full nexo-input px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Validez (días)
                </label>
                <input
                  type="number"
                  min={1}
                  value={validityDays}
                  onChange={(e) => setValidityDays(Math.max(1, Number(e.target.value) || 20))}
                  className="w-full nexo-input px-3 py-2 text-sm font-mono-nexo"
                />
              </div>
            </div>
          </div>

          {/* Página 1: Edición Física */}
          <div className="nexo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Página 1 del PDF
                </div>
                <h3 className="font-display font-bold text-base text-[#0D0D0F]">Edición física</h3>
              </div>
              <button
                type="button"
                onClick={() => addItem(setEditionItems, false)}
                className="nexo-btn bg-white px-3 py-1.5 text-xs inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar ítem
              </button>
            </div>

            <div className="space-y-3">
              {editionItems.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-[10px] border-2 border-[#0D0D0F] space-y-2 transition-opacity ${
                    item.enabled ? 'bg-[#F4F1E8]' : 'bg-[#EAE5D7]/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        updateItem(editionItems, setEditionItems, item.id, { enabled: e.target.checked })
                      }
                      className="accent-[#901D78] w-4 h-4 shrink-0"
                    />
                    <input
                      value={item.title}
                      onChange={(e) =>
                        updateItem(editionItems, setEditionItems, item.id, { title: e.target.value })
                      }
                      className="flex-1 nexo-input px-2.5 py-1.5 text-sm font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.price}
                      onChange={(e) =>
                        updateItem(editionItems, setEditionItems, item.id, {
                          price: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-32 nexo-input px-2.5 py-1.5 text-sm font-mono-nexo text-right font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(setEditionItems, item.id)}
                      className="p-1.5 text-[#5A5A66] hover:text-[#901D78] cursor-pointer"
                      title="Quitar ítem"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) =>
                      updateItem(editionItems, setEditionItems, item.id, { description: e.target.value })
                    }
                    placeholder="Explicación o detalle opcional que aparece debajo del título..."
                    className="w-full nexo-input px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Página 2: Opciones de Impresión */}
          <div className="nexo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Página 2 del PDF
                </div>
                <h3 className="font-display font-bold text-base text-[#0D0D0F]">
                  Opciones de impresión (estimado)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => addItem(setPrintItems, true)}
                className="nexo-btn bg-white px-3 py-1.5 text-xs inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar tirada
              </button>
            </div>

            <div className="space-y-3">
              {printItems.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-[10px] border-2 border-[#0D0D0F] space-y-2 transition-opacity ${
                    item.enabled ? 'bg-[#F7EAF4]/70' : 'bg-[#EAE5D7]/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        updateItem(printItems, setPrintItems, item.id, { enabled: e.target.checked })
                      }
                      className="accent-[#901D78] w-4 h-4 shrink-0"
                    />
                    <input
                      value={item.title}
                      onChange={(e) =>
                        updateItem(printItems, setPrintItems, item.id, { title: e.target.value })
                      }
                      className="flex-1 nexo-input px-2.5 py-1.5 text-sm font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.price}
                      onChange={(e) =>
                        updateItem(printItems, setPrintItems, item.id, {
                          price: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-32 nexo-input px-2.5 py-1.5 text-sm font-mono-nexo text-right font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(setPrintItems, item.id)}
                      className="p-1.5 text-[#5A5A66] hover:text-[#901D78] cursor-pointer"
                      title="Quitar tirada"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={item.description}
                    onChange={(e) =>
                      updateItem(printItems, setPrintItems, item.id, { description: e.target.value })
                    }
                    className="w-full nexo-input px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Observaciones */}
          <div className="nexo-card p-4 space-y-2">
            <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66]">
              Observaciones adicionales (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Formas de pago, tiempos de producción, seña..."
              className="w-full nexo-input px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Resumen en vivo */}
        <div className="lg:col-span-4 space-y-4">
          <div className="nexo-card-dark p-5 space-y-4 sticky top-6">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">
                Resumen del presupuesto
              </div>
              <div className="font-display text-lg font-bold text-white mt-1 truncate">
                {authorName.trim() || 'Sin nombre aún'}
              </div>
              {bookTitle.trim() && (
                <div className="text-xs text-white/70 truncate">{bookTitle.trim()}</div>
              )}
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-white/80">Edición física</span>
                <span className="font-mono-nexo font-bold text-[#F5D000] text-lg">
                  {formatARS(editionTotal)}
                </span>
              </div>

              {printItems
                .filter((i) => i.enabled)
                .map((i) => (
                  <div key={i.id} className="pt-2 border-t border-white/10 space-y-0.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-white/75 truncate pr-2">{i.title}</span>
                      <span className="font-mono-nexo font-bold">{formatARS(i.price)}</span>
                    </div>
                    <div className="flex justify-between text-white/55 font-mono-nexo text-[10px]">
                      <span>Combo (Edición + Imp.)</span>
                      <span>{formatARS(editionTotal + i.price)}</span>
                    </div>
                  </div>
                ))}
            </div>

            <button
              type="button"
              onClick={handleGeneratePdf}
              className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              Emitir Presupuesto PDF (2 págs.)
            </button>

            <p className="font-mono-nexo text-[10px] text-white/60 text-center">
              Validez: {validityDays} días · Logo Nexo Editorial en ambas páginas
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
