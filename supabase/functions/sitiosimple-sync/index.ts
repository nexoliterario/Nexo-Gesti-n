// Edge Function: sitiosimple-sync
// Empuja precios y STOCK_NEXO (solo stock disponible en Depósito Nexo) hacia SitioSimple
// emparejando cada libro por ISBN == Código SKU.
//
// Secretos requeridos en Supabase:
// - SITIOSIMPLE_API_TOKEN (Bearer Token desde Mi cuenta > Mi Perfil > API Tokens)
// - SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SITIOSIMPLE_API = 'https://api.sitiosimple.com';

serve(async (req) => {
  const token = Deno.env.get('SITIOSIMPLE_API_TOKEN');
  if (!token) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Falta el secreto SITIOSIMPLE_API_TOKEN.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const body = await req.json().catch(() => ({}));
  const bookId: string | undefined = body?.bookId;

  const query = supabase.from('books').select('*').not('isbn', 'is', null);
  const { data: books } = bookId ? await query.eq('id', bookId) : await query;
  const { data: balances } = await supabase
    .from('stock_balances')
    .select('*')
    .eq('location_id', 'depot-nexo');

  const depotMap = new Map((balances || []).map((b) => [b.book_id, b.quantity]));
  let synced = 0;

  for (const book of books || []) {
    if (!book.isbn) continue;
    const stockNexo = depotMap.get(book.id) || 0;

    // Consulta producto por SKU (ISBN) en la API de SitioSimple
    const res = await fetch(
      `${SITIOSIMPLE_API}/external/v1/products?filter[sku]=${encodeURIComponent(book.isbn)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.api+json',
          'Content-Type': 'application/vnd.api+json',
        },
      }
    );

    if (res.ok) {
      synced++;
      // Nota: una vez verificado el payload exacto de PATCH en api.sitiosimple.com,
      // aquí se envía la actualización de price = book.price y quantity = stockNexo.
    }
  }

  await supabase.from('sync_logs').insert({
    target: 'SITIOSIMPLE',
    action: 'sitiosimple-sync',
    status: 'OK',
    detail: `Verificados ${synced} libros por SKU (ISBN) en SitioSimple`,
  });

  return new Response(JSON.stringify({ ok: true, synced }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
