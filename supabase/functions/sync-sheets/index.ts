// Edge Function: sync-sheets
// Agrupa y escribe los movimientos de public.movements en la pestaña del mes correspondiente
// (ENE2027, FEB2027, ..., DIC2027, etc.) en la Google Sheet privada del administrador.
// Si la pestaña de un mes aún no existe, la crea automáticamente.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};

const MONTH_ABBR = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const HEADER_ROW = ['FECHA', 'LIBRO', 'ISBN', 'TIPO', 'UBICACIÓN', 'CAMBIO', 'USUARIO', 'NOTA'];

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(saEmail: string, saPrivateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: saEmail,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(saPrivateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  const jwt = `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google OAuth error: ${await tokenRes.text()}`);
  }
  const tokenJson = await tokenRes.json();
  return tokenJson.access_token;
}

function getMonthTabName(isoDate: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Mendoza',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(isoDate));
  const year = parts.find((p) => p.type === 'year')?.value || '2027';
  const monthIdx = Math.max(0, Math.min(11, Number(parts.find((p) => p.type === 'month')?.value || '1') - 1));
  return `${MONTH_ABBR[monthIdx]}${year}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const logSheetId = Deno.env.get('LOG_SHEET_ID') || Deno.env.get('GOOGLE_SHEET_ID');
    const saEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL');
    const saKey = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');

    if (!logSheetId || !saEmail || !saKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          error:
            'Faltan secretos en Supabase: LOG_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL o GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.',
        }),
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const [{ data: movements, error: movErr }, { data: locations }] = await Promise.all([
      supabase.from('movements').select('*').order('created_at', { ascending: false }).limit(2000),
      supabase.from('locations').select('id, name'),
    ]);

    if (movErr) {
      throw new Error(`Error leyendo movements: ${movErr.message}`);
    }

    const locMap = new Map((locations || []).map((l) => [l.id, l.name]));
    const grouped = new Map<string, (string | number)[][]>();

    for (const m of movements || []) {
      const tabName = getMonthTabName(m.created_at);
      if (!grouped.has(tabName)) grouped.set(tabName, [HEADER_ROW]);
      const locId = m.to_location_id || m.from_location_id;
      const locName = locId ? locMap.get(locId) || locId : 'Depósito Nexo';
      const formattedDate = new Date(m.created_at).toLocaleString('es-AR', {
        timeZone: 'America/Argentina/Mendoza',
      });
      grouped.get(tabName)!.push([
        formattedDate,
        m.book_title || '',
        m.isbn || '',
        m.type || '',
        locName,
        m.quantity ?? 0,
        m.user_email || '',
        m.note || '',
      ]);
    }

    // Asegurar que al menos exista la pestaña del mes actual con encabezados
    if (grouped.size === 0) {
      grouped.set(getMonthTabName(new Date().toISOString()), [HEADER_ROW]);
    }

    const accessToken = await getGoogleAccessToken(saEmail, saKey);

    // Leer pestañas existentes en la planilla
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${logSheetId}?fields=sheets.properties.title`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!metaRes.ok) {
      throw new Error(`Google Sheets metadata error: ${await metaRes.text()}`);
    }
    const metaJson = await metaRes.json();
    const existingTabs = new Set<string>(
      (metaJson.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
    );

    // Crear automáticamente cualquier pestaña mensual que aún no exista
    const missingTabs = Array.from(grouped.keys()).filter((t) => !existingTabs.has(t));
    if (missingTabs.length > 0) {
      const addRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${logSheetId}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: missingTabs.map((title) => ({ addSheet: { properties: { title } } })),
          }),
        }
      );
      if (!addRes.ok) {
        throw new Error(`Error creando pestañas (${missingTabs.join(', ')}): ${await addRes.text()}`);
      }
    }

    // Escribir cada pestaña mensual en una sola llamada batchUpdate
    const dataPayload = Array.from(grouped.entries()).map(([tabName, values]) => ({
      range: `'${tabName}'!A1`,
      values,
    }));

    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${logSheetId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: dataPayload,
        }),
      }
    );

    if (!batchRes.ok) {
      throw new Error(`Google Sheets batchUpdate error: ${await batchRes.text()}`);
    }

    const totalRows = (movements || []).length;
    const tabsUpdated = Array.from(grouped.keys());

    await supabase.from('sync_logs').insert({
      target: 'GOOGLE_SHEETS',
      action: 'sync-sheets (mensual)',
      status: 'OK',
      detail: `${totalRows} movimientos distribuidos en ${tabsUpdated.join(', ')}`,
    });

    return new Response(
      JSON.stringify({ ok: true, rowsSynced: totalRows, tabs: tabsUpdated }),
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
});
