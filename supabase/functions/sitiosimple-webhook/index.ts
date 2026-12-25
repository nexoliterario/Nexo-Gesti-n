// Edge Function: sitiosimple-webhook
// Recibe en tiempo real las órdenes pagadas de nexoliterario.store (SitioSimple Webhook).
// Regla de negocio:
// - Descuenta del STOCK_NEXO ('depot-nexo') buscando cada ítem por SKU == ISBN.
// - Registra la venta con canal 'STORE' y reparto 0% Librería / 50% Nexo / 50% Autor.
// - Idempotente gracias a external_ref único.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  // Verificación obligatoria de secreto compartido (fail-closed)
  const expectedSecret = Deno.env.get('SITIOSIMPLE_WEBHOOK_SECRET');
  if (!expectedSecret) {
    return new Response(
      JSON.stringify({ ok: false, error: 'SITIOSIMPLE_WEBHOOK_SECRET no configurado' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
  const url = new URL(req.url);
  const providedSecret =
    req.headers.get('x-webhook-secret') ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    url.searchParams.get('secret') ||
    '';
  if (!providedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized webhook' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const payload = await req.json();
  const orderRef = String(payload?.id || payload?.data?.id || '');
  const rawItems: Array<{ sku?: string; quantity?: number; price?: number; name?: string }> =
    payload?.items || payload?.data?.attributes?.items || [];

  if (!orderRef || rawItems.length === 0) {
    return new Response(JSON.stringify({ ok: false, error: 'Payload inválido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // Evitar procesar dos veces la misma orden
  const { data: existing } = await supabase
    .from('orders')
    .select('id')
    .eq('external_ref', orderRef)
    .maybeSingle();

  if (existing) {
    return new Response(JSON.stringify({ ok: true, duplicate: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let pvpTotal = 0;
  let totalUnits = 0;
  const orderItems = [];

  for (const item of rawItems) {
    const sku = (item.sku || '').replace(/[^0-9Xx]/g, '').toUpperCase();
    const qty = Math.max(1, Number(item.quantity) || 1);
    const { data: book } = sku
      ? await supabase.from('books').select('*').eq('isbn', sku).maybeSingle()
      : { data: null };

    const unitPrice = Number(item.price) || book?.price || 0;
    const subtotal = unitPrice * qty;
    const nexoAmount = Math.round(subtotal * 0.5);
    const authorAmount = subtotal - nexoAmount;

    pvpTotal += subtotal;
    totalUnits += qty;

    if (book) {
      const { data: bal } = await supabase
        .from('stock_balances')
        .select('quantity')
        .eq('book_id', book.id)
        .eq('location_id', 'depot-nexo')
        .maybeSingle();

      const nextQty = Math.max(0, (bal?.quantity || 0) - qty);
      await supabase.from('stock_balances').upsert({
        book_id: book.id,
        location_id: 'depot-nexo',
        quantity: nextQty,
        updated_at: new Date().toISOString(),
      });

      await supabase.from('movements').insert({
        book_id: book.id,
        isbn: book.isbn,
        book_title: book.title,
        type: 'VENTA_STORE',
        quantity: -qty,
        from_location_id: 'depot-nexo',
        channel: 'STORE',
        unit_price: unitPrice,
        user_email: 'webhook@sitiosimple',
        note: `Orden Store #${orderRef}`,
      });
    }

    orderItems.push({
      book_id: book?.id || null,
      isbn: sku,
      title: book?.title || item.name || sku,
      author: book?.author || 'Nexo Editorial',
      type: book?.type || 'NEXO',
      quantity: qty,
      unit_price: unitPrice,
      subtotal,
      bookstore_amount: 0,
      nexo_amount: nexoAmount,
      author_amount: authorAmount,
    });
  }

  const nexoTotal = Math.round(pvpTotal * 0.5);
  const authorTotal = pvpTotal - nexoTotal;

  const { data: order } = await supabase
    .from('orders')
    .insert({
      number: `STR-${orderRef.slice(-6)}`,
      channel: 'STORE',
      location_id: 'depot-nexo',
      location_name: 'nexoliterario.store',
      status: 'LIQUIDADO',
      bookstore_pct: 0,
      nexo_pct: 50,
      author_pct: 50,
      total_units: totalUnits,
      pvp_total: pvpTotal,
      bookstore_total: 0,
      nexo_total: nexoTotal,
      author_total: authorTotal,
      external_ref: orderRef,
      created_by: 'webhook@sitiosimple',
    })
    .select('id')
    .single();

  if (order) {
    await supabase.from('order_items').insert(orderItems.map((it) => ({ ...it, order_id: order.id })));
  }

  await supabase.from('sync_logs').insert({
    target: 'WEBHOOK_STORE',
    action: `Orden #${orderRef}`,
    status: 'OK',
    detail: `${totalUnits} u. · PVP $${pvpTotal} (50% Nexo / 50% Autor)`,
  });

  return new Response(JSON.stringify({ ok: true, orderRef }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
