import { useMemo, useState } from 'react';
import { FileText, Printer, Plus, Trash2, RotateCcw, Check } from 'lucide-react';
import { formatARS, formatDateShort } from '../utils/format';
import { useGestionStore } from '../store/useGestionStore';

type TierId = 'BASICO' | 'INTERMEDIO' | 'PREMIUM';

interface QuoteItem {
  id: string;
  title: string;
  description: string;
  price: number;
  enabled: boolean;
}

interface TierConfig {
  id: TierId;
  name: string;
  badge: string;
  tagline: string;
  highlights: string[];
  featured?: boolean;
  editionItems: QuoteItem[];
  printItems: QuoteItem[];
}

const PRINT_SPEC_80 =
  'Libro de 14 x 21 cm, papel ahuesado de 80 gr, encuadernado tapa blanda premium con solapas full color, laminado mate y relieve con laca brillante sectorizada.';

const PRINT_SPEC_90_METAL =
  'Libro de 14 x 21 cm, papel ahuesado de 90 gr, tapa full color con solapas, laminado mate, relieve en laca brillante y metalizado sectorizado.';

const TIERS: TierConfig[] = [
  {
    id: 'BASICO',
    name: 'BÁSICO',
    badge: 'IDEAL PRIMERA PUBLICACIÓN',
    tagline: 'Todo lo esencial para transformar el manuscrito en un libro impreso profesional.',
    highlights: [
      'Corrección ortotipográfica y de estilo',
      'Edición integral (cohesión del texto, historia y personajes)',
      'Maquetación interior y diseño de portada',
      'Impresión de 50 ejemplares (14 × 21 cm)',
      'Papel ahuesado de 80 g',
      'Tapa full color con solapas, laminado mate y relieve con laca brillante',
    ],
    editionItems: [
      {
        id: 'bas-edicion',
        title: 'Edición y Corrección Ortotipográfica y de Estilo',
        description: 'Incluye edición integral (cohesión del texto, historia y personajes).',
        price: 200000,
        enabled: true,
      },
      {
        id: 'bas-maqueta',
        title: 'Maqueta física',
        description: 'Maquetación interior lista para imprenta.',
        price: 120000,
        enabled: true,
      },
      {
        id: 'bas-portada',
        title: 'Diseño de portada',
        description:
          'Incluye maquetación de portada, contraportada y solapas, con archivos aparte para las zonas con relieve para enviar a impresión.',
        price: 75000,
        enabled: true,
      },
      {
        id: 'bas-isbn',
        title: 'Registro de ISBN y legales',
        description: '',
        price: 40000,
        enabled: true,
      },
    ],
    printItems: [
      {
        id: 'bas-imp-50',
        title: 'IMPRESIÓN 50 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_80}`,
        price: 390000,
        enabled: true,
      },
      {
        id: 'bas-imp-100',
        title: 'IMPRESIÓN 100 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_80}`,
        price: 680000,
        enabled: true,
      },
    ],
  },
  {
    id: 'INTERMEDIO',
    name: 'INTERMEDIO',
    badge: 'MÁS ELEGIDO',
    tagline: 'Suma edición digital y terminaciones editoriales de mayor impacto visual.',
    featured: true,
    highlights: [
      'Corrección ortotipográfica y de estilo',
      'Edición integral (cohesión del texto, historia y personajes)',
      'Maquetación interior y diseño de portada',
      'E-book incluido listo para distribución digital',
      'Impresión de 50 ejemplares (14 × 21 cm) en papel ahuesado 80 g',
      'Tapa full color con solapas, laminado mate y relieve con laca brillante',
      'Banner promocional de 190 × 90 cm',
    ],
    editionItems: [
      {
        id: 'int-edicion',
        title: 'Edición y Corrección Ortotipográfica y de Estilo',
        description: 'Incluye edición integral (cohesión del texto, historia y personajes).',
        price: 200000,
        enabled: true,
      },
      {
        id: 'int-maqueta',
        title: 'Maqueta física',
        description: 'Maquetación interior lista para imprenta.',
        price: 120000,
        enabled: true,
      },
      {
        id: 'int-portada',
        title: 'Diseño de portada',
        description:
          'Incluye maquetación de portada, contraportada y solapas, con archivos aparte para las zonas con relieve para enviar a impresión.',
        price: 75000,
        enabled: true,
      },
      {
        id: 'int-ebook',
        title: 'E-book incluido',
        description: 'Edición digital lista para distribución.',
        price: 0,
        enabled: true,
      },
      {
        id: 'int-isbn',
        title: 'Registro de ISBN y legales',
        description: '',
        price: 40000,
        enabled: true,
      },
      {
        id: 'int-banner',
        title: 'Banner promocional de 190 × 90 cm',
        description: 'Diseño e impresión para lanzamientos y presentaciones.',
        price: 0,
        enabled: true,
      },
    ],
    printItems: [
      {
        id: 'int-imp-50',
        title: 'IMPRESIÓN 50 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_80}`,
        price: 390000,
        enabled: true,
      },
      {
        id: 'int-imp-100',
        title: 'IMPRESIÓN 100 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_80}`,
        price: 680000,
        enabled: true,
      },
    ],
  },
  {
    id: 'PREMIUM',
    name: 'PREMIUM',
    badge: 'EDICIÓN DE COLECCIÓN',
    tagline: 'Acabados de lujo, papel de mayor gramaje y piezas promocionales a medida.',
    highlights: [
      'Corrección ortotipográfica y de estilo',
      'Edición integral (cohesión del texto, historia y personajes)',
      'Maquetación interior y diseño de portada',
      'E-book incluido',
      'Impresión de 50 ejemplares (14 × 21 cm) en papel ahuesado 90 g',
      'Tapa full color con solapas, laminado mate, relieve en laca brillante y metalizado sectorizado',
      'Banner promocional de 190 × 90 cm',
      'Merchandising personalizado para lanzamientos y ferias',
    ],
    editionItems: [
      {
        id: 'pre-edicion',
        title: 'Edición y Corrección Ortotipográfica y de Estilo',
        description: 'Incluye edición integral (cohesión del texto, historia y personajes).',
        price: 200000,
        enabled: true,
      },
      {
        id: 'pre-maqueta',
        title: 'Maqueta física',
        description: 'Maquetación interior lista para imprenta.',
        price: 120000,
        enabled: true,
      },
      {
        id: 'pre-portada',
        title: 'Diseño de portada',
        description:
          'Portada, contraportada y solapas con archivos aparte para zonas con relieve y metalizado sectorizado.',
        price: 75000,
        enabled: true,
      },
      {
        id: 'pre-ebook',
        title: 'E-book incluido',
        description: 'Edición digital lista para distribución.',
        price: 0,
        enabled: true,
      },
      {
        id: 'pre-isbn',
        title: 'Registro de ISBN y legales',
        description: '',
        price: 40000,
        enabled: true,
      },
      {
        id: 'pre-banner',
        title: 'Banner promocional de 190 × 90 cm',
        description: 'Diseño e impresión para lanzamientos y presentaciones.',
        price: 0,
        enabled: true,
      },
      {
        id: 'pre-merch',
        title: 'Merchandising personalizado',
        description: 'Piezas promocionales a medida para lanzamientos y ferias.',
        price: 0,
        enabled: true,
      },
    ],
    printItems: [
      {
        id: 'pre-imp-50',
        title: 'IMPRESIÓN 50 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_90_METAL}`,
        price: 390000,
        enabled: true,
      },
      {
        id: 'pre-imp-100',
        title: 'IMPRESIÓN 100 EJEMPLARES',
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${PRINT_SPEC_90_METAL}`,
        price: 680000,
        enabled: true,
      },
    ],
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cloneItems(items: QuoteItem[]): QuoteItem[] {
  return items.map((it) => ({ ...it }));
}

function openQuotePrintWindow(params: {
  tier: TierConfig;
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
  const cleanName = params.authorName.trim().toUpperCase();
  const headerTitle = cleanName ? `PRESUPUESTO ${cleanName}` : 'PRESUPUESTO DE EDICIÓN';
  const formattedDate = formatDateShort(params.quoteDate);

  const bannerHeader = `
    <div class="banner">
      <img src="${logoUrl}" alt="Nexo Editorial" class="logo" />
    </div>
  `;

  const titleBlock = `
    <div class="title-block">
      <div class="tier-pill">PLAN ${escapeHtml(params.tier.name)} · ${escapeHtml(params.tier.badge)}</div>
      <h1>${escapeHtml(headerTitle)}</h1>
      <div class="subtitle">
        ${
          params.bookTitle.trim()
            ? `Obra: <strong>${escapeHtml(params.bookTitle.trim())}</strong> · ${formattedDate}`
            : `Fecha de emisión: ${formattedDate}`
        }
      </div>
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
        <td class="col-price">${i.price > 0 ? formatARS(i.price) : 'Incluido'}</td>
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
          <div>${i.price > 0 ? formatARS(i.price) : 'A cotizar'}</div>
          ${
            i.price > 0
              ? `<div class="combo">Total c/ edición: ${formatARS(params.editionTotal + i.price)}</div>`
              : ''
          }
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
        padding: 24mm 20mm 14mm;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .logo { height: 34mm; width: auto; display: block; }
      .content { padding: 10mm 16mm 0; flex: 1; }
      .title-block { text-align: center; margin-bottom: 8mm; }
      .tier-pill {
        display: inline-block;
        background: #F5D000;
        color: #0D0D0F;
        border: 2px solid #0D0D0F;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        padding: 4px 12px;
        border-radius: 999px;
        margin-bottom: 8px;
      }
      h1 {
        font-family: 'Space Grotesk', sans-serif;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.01em;
        margin: 0;
        color: #0D0D0F;
      }
      .subtitle { font-size: 12px; color: #5A5A66; margin-top: 4px; }
      table {
        width: 100%;
        border-collapse: collapse;
        border: 2px solid #0D0D0F;
        margin-bottom: 8mm;
      }
      th {
        background: #3B182E;
        color: #FFFFFF;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        padding: 11px 16px;
        border: 2px solid #0D0D0F;
        text-align: center;
      }
      td { border: 2px solid #0D0D0F; padding: 13px 16px; vertical-align: middle; }
      .col-item { width: 56%; background: #9B3C82; text-align: center; }
      .item-title {
        font-family: 'Space Grotesk', sans-serif;
        font-weight: 700;
        font-size: 13.5px;
        line-height: 1.3;
        color: #FFFFFF;
      }
      .item-desc {
        margin-top: 5px;
        font-size: 11.5px;
        line-height: 1.4;
        color: #F7EAF4;
        font-weight: 500;
      }
      .col-price {
        width: 44%;
        background: #FFFFFF;
        color: #0D0D0F;
        text-align: center;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 19px;
        font-weight: 700;
      }
      .combo {
        font-size: 11px;
        color: #5A5A66;
        font-family: 'Plus Jakarta Sans', sans-serif;
        font-weight: 600;
        margin-top: 4px;
      }
      tr.total-row .col-item { background: #6D145B; }
      tr.total-row .col-price { background: #F4F1E8; font-size: 22px; }
      .notes {
        border: 2px solid #0D0D0F;
        background: #F4F1E8;
        border-radius: 8px;
        padding: 11px 15px;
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
    <div class="page ${hasPrintPage ? 'page-break' : ''}">
      <div>
        ${bannerHeader}
        <div class="content">
          ${titleBlock}
          <table>
            <thead>
              <tr><th>ITEMS CONTEMPLADOS</th><th>PRECIO</th></tr>
            </thead>
            <tbody>
              ${editionRows}
              <tr class="total-row">
                <td class="col-item">
                  <div class="item-title" style="color:#F5D000;">PRECIO FINAL EDICIÓN · ${escapeHtml(params.tier.name)}</div>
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
    <div class="page">
      <div>
        ${bannerHeader}
        <div class="content">
          ${titleBlock}
          <table>
            <thead>
              <tr><th>ITEMS CONTEMPLADOS</th><th>PRECIO</th></tr>
            </thead>
            <tbody>${printRows}</tbody>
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
  const recordIssuedQuote = useGestionStore((s) => s.recordIssuedQuote);
  const showToast = useGestionStore((s) => s.showToast);

  const [selectedTierId, setSelectedTierId] = useState<TierId>('INTERMEDIO');
  const [authorName, setAuthorName] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [quoteDate, setQuoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [validityDays, setValidityDays] = useState(20);
  const [notes, setNotes] = useState('');

  const initialTier = TIERS.find((t) => t.id === 'INTERMEDIO')!;
  const [editionItems, setEditionItems] = useState<QuoteItem[]>(cloneItems(initialTier.editionItems));
  const [printItems, setPrintItems] = useState<QuoteItem[]>(cloneItems(initialTier.printItems));
  const [customPrintQty, setCustomPrintQty] = useState('150');
  const [customPrintPrice, setCustomPrintPrice] = useState('');

  const activeTier = useMemo(
    () => TIERS.find((t) => t.id === selectedTierId) || TIERS[0],
    [selectedTierId]
  );

  const selectTier = (tier: TierConfig) => {
    setSelectedTierId(tier.id);
    setEditionItems(cloneItems(tier.editionItems));
    setPrintItems(cloneItems(tier.printItems));
  };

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
          ? `(Precio estimado, se confirma al cerrar la maqueta final): ${
              selectedTierId === 'PREMIUM' ? PRINT_SPEC_90_METAL : PRINT_SPEC_80
            }`
          : '',
        price: 0,
        enabled: true,
      },
    ]);
  };

  const addCustomPrintRun = () => {
    const qty = Math.max(1, Math.round(Number(customPrintQty) || 0));
    if (!qty) return;
    const price = Math.max(0, Math.round(Number(customPrintPrice) || 0));
    const spec = selectedTierId === 'PREMIUM' ? PRINT_SPEC_90_METAL : PRINT_SPEC_80;
    setPrintItems((prev) => [
      ...prev,
      {
        id: `imp-custom-${Date.now()}`,
        title: `IMPRESIÓN ${qty} EJEMPLARES`,
        description: `(Precio estimado, se confirma al cerrar la maqueta final): ${spec}`,
        price,
        enabled: true,
      },
    ]);
    setCustomPrintPrice('');
  };

  const removeItem = (setter: React.Dispatch<React.SetStateAction<QuoteItem[]>>, id: string) => {
    setter((prev) => prev.filter((it) => it.id !== id));
  };

  const handleReset = () => {
    selectTier(activeTier);
    setValidityDays(20);
    setNotes('');
  };

  const handleGeneratePdf = () => {
    recordIssuedQuote({
      tier: activeTier.id,
      authorName: authorName.trim() || 'Sin nombre especificado',
      bookTitle: bookTitle.trim() || undefined,
      validityDays,
      editionItems: editionItems
        .filter((i) => i.enabled)
        .map((i) => ({ title: i.title, price: i.price })),
      printItems: printItems
        .filter((i) => i.enabled)
        .map((i) => ({ title: i.title, price: i.price })),
      editionTotal,
      notes: notes.trim() || undefined,
    });
    showToast('Presupuesto registrado en Admin y listo para imprimir');
    openQuotePrintWindow({
      tier: activeTier,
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
            Sistema de 3 planes · Nexo Editorial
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
            Restaurar plan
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

      {/* Selector visual de 3 Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {TIERS.map((tier) => {
          const isSelected = selectedTierId === tier.id;
          const isFeatured = Boolean(tier.featured);
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => selectTier(tier)}
              className={`text-left rounded-[12px] border-2 border-[#0D0D0F] p-5 flex flex-col justify-between transition-all cursor-pointer ${
                isFeatured
                  ? 'bg-[#901D78] text-white shadow-[5px_5px_0_#F5D000]'
                  : 'bg-[#F4F1E8] text-[#0D0D0F] shadow-[4px_4px_0_#0D0D0F]'
              } ${isSelected ? 'ring-4 ring-[#F5D000]/80 -translate-y-0.5' : 'opacity-90 hover:opacity-100'}`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-xl tracking-tight">{tier.name}</span>
                  <span className="font-mono-nexo text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#0D0D0F] text-[#F5D000]">
                    {tier.badge}
                  </span>
                </div>
                <p className={`text-xs leading-relaxed ${isFeatured ? 'text-white/90' : 'text-[#5A5A66]'}`}>
                  {tier.tagline}
                </p>
                <ul className="space-y-1.5 text-xs pt-1">
                  {tier.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span
                        className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                          isFeatured ? 'bg-[#F5D000]' : 'bg-[#901D78]'
                        }`}
                      />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4">
                <span
                  className={`w-full nexo-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5 ${
                    isFeatured
                      ? 'bg-[#F5D000] text-[#0D0D0F]'
                      : isSelected
                      ? 'bg-[#901D78] text-white'
                      : 'bg-white text-[#0D0D0F]'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  {isSelected ? `Plan ${tier.name} seleccionado` : `Usar plan ${tier.name}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Editor de datos + ítems */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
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
                  placeholder="Nombre y apellido del autor"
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
                  placeholder="Título del libro"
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

          {/* Página 1: Edición */}
          <div className="nexo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Página 1 del PDF · Plan {activeTier.name}
                </div>
                <h3 className="font-display font-bold text-base text-[#0D0D0F]">
                  Ítems de edición y servicios
                </h3>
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
                    placeholder="Explicación o detalle opcional..."
                    className="w-full nexo-input px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Página 2: Impresión */}
          <div className="nexo-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold">
                  Página 2 del PDF · Plan {activeTier.name}
                </div>
                <h3 className="font-display font-bold text-base text-[#0D0D0F]">
                  Opciones de impresión (estimado)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => addItem(setPrintItems, true)}
                className="nexo-btn bg-white px-3 py-1.5 text-xs inline-flex items-center gap-1 self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar tirada
              </button>
            </div>

            {/* Tirada personalizada por cantidad */}
            <div className="p-3 rounded-[10px] bg-[#F4F1E8] border-2 border-dashed border-[#901D78] flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="flex-1">
                <label className="block font-mono-nexo text-[10px] uppercase text-[#901D78] font-bold mb-1">
                  Tirada personalizada (cant. ejemplares)
                </label>
                <input
                  type="number"
                  min={1}
                  value={customPrintQty}
                  onChange={(e) => setCustomPrintQty(e.target.value)}
                  placeholder="Ej: 150"
                  className="w-full nexo-input px-2.5 py-1.5 text-sm font-mono-nexo font-bold"
                />
              </div>
              <div className="flex-1">
                <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66] mb-1">
                  Precio estimado ($, opcional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={customPrintPrice}
                  onChange={(e) => setCustomPrintPrice(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustomPrintRun()}
                  placeholder="Dejar vacío = A cotizar"
                  className="w-full nexo-input px-2.5 py-1.5 text-sm font-mono-nexo"
                />
              </div>
              <button
                type="button"
                onClick={addCustomPrintRun}
                className="nexo-btn nexo-btn-primary px-3.5 py-2 text-xs inline-flex items-center justify-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Sumar tirada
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

          <div className="nexo-card p-4 space-y-2">
            <label className="block font-mono-nexo text-[10px] uppercase text-[#5A5A66]">
              Observaciones adicionales (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Formas de pago, tiempos de producción, condiciones..."
              className="w-full nexo-input px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Resumen */}
        <div className="lg:col-span-4 space-y-4">
          <div className="nexo-card-dark p-5 space-y-4 sticky top-6">
            <div>
              <div className="font-mono-nexo text-[10px] uppercase text-[#F5D000]">
                Plan {activeTier.name} · Resumen
              </div>
              <div className="font-display text-lg font-bold text-white mt-1 truncate">
                {authorName.trim() || 'Sin destinatario aún'}
              </div>
              {bookTitle.trim() && (
                <div className="text-xs text-white/70 truncate">{bookTitle.trim()}</div>
              )}
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-white/80">Total edición</span>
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
                      <span className="font-mono-nexo font-bold">
                        {i.price > 0 ? formatARS(i.price) : 'A cotizar'}
                      </span>
                    </div>
                    {i.price > 0 && (
                      <div className="flex justify-between text-white/55 font-mono-nexo text-[10px]">
                        <span>Combo (Edición + Imp.)</span>
                        <span>{formatARS(editionTotal + i.price)}</span>
                      </div>
                    )}
                  </div>
                ))}
            </div>

            <button
              type="button"
              onClick={handleGeneratePdf}
              className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              Emitir Presupuesto PDF
            </button>

            <p className="font-mono-nexo text-[10px] text-white/60 text-center">
              Validez: {validityDays} días · Los ítems en $0 figuran como “Incluido” o “A cotizar”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
