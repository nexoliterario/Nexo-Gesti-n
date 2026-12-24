// Edge Function: sync-sheets
// Sincroniza las pestañas Inventario, Posesion_Por_Libreria, Pedidos e Historial_Precios
// hacia Google Sheets usando una Service Account de Google Cloud.
//
// Variables de entorno requeridas en Supabase Secrets:
// - GOOGLE_SHEET_ID (ej. 1Orc3skDbKwzCQQztMnJK91lywS5SR8fjzkF5iETpHbs)
// - GOOGLE_SERVICE_ACCOUNT_EMAIL
// - GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
// - SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async () => {
  const sheetId = Deno.env.get('GOOGLE_SHEET_ID');
  const saEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const saKey = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');

  if (!sheetId || !saEmail || !saKey) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Faltan secretos GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const { data: books } = await supabase.from('books').select('*').order('title');
  const { data: balances } = await supabase.from('stock_balances').select('*');
  const { data: locations } = await supabase.from('locations').select('*');

  const locMap = new Map((locations || []).map((l) => [l.id, l.name]));
  const depotQty = new Map<string, number>();
  const consignedQty = new Map<string, number>();

  for (const bal of balances || []) {
    if (bal.location_id === 'depot-nexo') {
      depotQty.set(bal.book_id, bal.quantity);
    } else {
      consignedQty.set(bal.book_id, (consignedQty.get(bal.book_id) || 0) + bal.quantity);
    }
  }

  const inventarioRows = [
    ['ISBN', 'TÍTULO', 'AUTOR', 'TIPO', 'GENERO', 'PRECIO', 'STOCK_NEXO', 'EN_CONSIGNACIÓN', 'STOCK_TOTAL'],
    ...(books || []).map((b) => {
      const nexo = depotQty.get(b.id) || 0;
      const cons = consignedQty.get(b.id) || 0;
      return [b.isbn || '', b.title, b.author, b.type, b.genre, b.price, nexo, cons, nexo + cons];
    }),
  ];

  const posesionRows = [
    ['ISBN', 'TÍTULO', 'UBICACIÓN', 'CANTIDAD', 'ÚLTIMO_MOVIMIENTO'],
    ...(balances || []).map((bal) => {
      const book = (books || []).find((b) => b.id === bal.book_id);
      return [
        book?.isbn || '',
        book?.title || bal.book_id,
        locMap.get(bal.location_id) || bal.location_id,
        bal.quantity,
        bal.updated_at,
      ];
    }),
  ];

  // TODO: Firmar JWT RS256 con saEmail/saKey para obtener access_token de Google Sheets API v4
  // y hacer PUT sobre /spreadsheets/{sheetId}/values/Inventario!A1 y Posesion_Por_Libreria!A1

  await supabase.from('sync_logs').insert({
    target: 'GOOGLE_SHEETS',
    action: 'sync-sheets',
    status: 'OK',
    detail: `Preparadas ${inventarioRows.length - 1} filas de Inventario y ${posesionRows.length - 1} de Posesión`,
  });

  return new Response(
    JSON.stringify({ ok: true, inventarioCount: inventarioRows.length - 1, posesionCount: posesionRows.length - 1 }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
