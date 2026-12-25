// Edge Function: sync-sheets
// Escribe en tiempo real los movimientos de public.movements en la Google Sheet privada
// del administrador (LOG_SHEET_ID) usando una Service Account (JWT RS256 nativo con Web Crypto).
//
// Secretos requeridos en Supabase (Edge Functions > Secrets):
// - LOG_SHEET_ID (ej. 1dUG2w3NS4mhp_aVNVhslsl2vIh-vaF9z0vU7Edqr1fQ)
// - GOOGLE_SERVICE_ACCOUNT_EMAIL (nexo-gestion-sheets@biblionexo-517920.iam.gserviceaccount.com)
// - GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY (campo "private_key" del JSON descargado)
// (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los provee Supabase automáticamente)

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};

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
      supabase.from('movements').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('locations').select('id, name'),
    ]);

    if (movErr) {
      throw new Error(`Error leyendo movements: ${movErr.message}`);
    }

    const locMap = new Map((locations || []).map((l) => [l.id, l.name]));
    const rows = [
      ['FECHA', 'LIBRO', 'ISBN', 'TIPO', 'UBICACIÓN', 'CAMBIO', 'USUARIO', 'NOTA'],
      ...(movements || []).map((m) => {
        const locId = m.to_location_id || m.from_location_id;
        const locName = locId ? locMap.get(locId) || locId : 'Depósito Nexo';
        const formattedDate = new Date(m.created_at).toLocaleString('es-AR', {
          timeZone: 'America/Argentina/Mendoza',
        });
        return [
          formattedDate,
          m.book_title || '',
          m.isbn || '',
          m.type || '',
          locName,
          m.quantity ?? 0,
          m.user_email || '',
          m.note || '',
        ];
      }),
    ];

    const accessToken = await getGoogleAccessToken(saEmail, saKey);
    const range = encodeURIComponent('Movimientos!A1');
    const sheetsRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${logSheetId}/values/${range}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );

    if (!sheetsRes.ok) {
      throw new Error(`Google Sheets API error: ${await sheetsRes.text()}`);
    }

    await supabase.from('sync_logs').insert({
      target: 'GOOGLE_SHEETS',
      action: 'sync-sheets (Movimientos)',
      status: 'OK',
      detail: `Sincronizados ${rows.length - 1} movimientos en hoja privada`,
    });

    return new Response(
      JSON.stringify({ ok: true, rowsSynced: rows.length - 1 }),
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
});
