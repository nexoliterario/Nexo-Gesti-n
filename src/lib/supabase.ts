import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export const GOOGLE_SHEET_ID =
  import.meta.env.VITE_GOOGLE_SHEET_ID || '1Orc3skDbKwzCQQztMnJK91lywS5SR8fjzkF5iETpHbs';

export const GOOGLE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/edit`;

export const LOG_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1dUG2w3NS4mhp_aVNVhslsl2vIh-vaF9z0vU7Edqr1fQ/edit?gid=0#gid=0';
