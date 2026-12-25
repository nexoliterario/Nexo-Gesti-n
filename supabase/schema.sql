-- =========================================================================
-- Nexo Gestión — Esquema PostgreSQL para Supabase + RLS por Lista Blanca
-- =========================================================================

-- 1. Lista blanca de usuarios autorizados (Google OAuth)
create table if not exists public.authorized_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  role text not null check (role in ('admin', 'operador')) default 'operador',
  active boolean not null default true,
  added_at timestamptz not null default now()
);

-- Helpers de autorización para RLS
create or replace function public.is_authorized_user()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.authorized_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and active = true
  );
$$;

create or replace function public.is_admin_user()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.authorized_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and role = 'admin'
      and active = true
  );
$$;

-- 2. Catálogo maestro de libros
create table if not exists public.books (
  id text primary key,
  isbn text unique,
  title text not null,
  author text not null default 'Nexo Editorial',
  type text not null check (type in ('NEXO', 'SOLO DISTRIBUCION')),
  genre text not null default '',
  price integer not null default 0,
  min_stock integer not null default 3,
  cover_url text,
  sitiosimple_id text,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 3. Ubicaciones / Custodios (Depósito Nexo + cada Librería)
create table if not exists public.locations (
  id text primary key,
  name text not null,
  is_depot boolean not null default false,
  contact_name text,
  phone text,
  email text,
  address text,
  tax_id text,
  bookstore_pct numeric not null default 30,
  nexo_pct numeric not null default 20,
  author_pct numeric not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.locations (id, name, is_depot, bookstore_pct, nexo_pct, author_pct)
values ('depot-nexo', 'Depósito Nexo (Store)', true, 0, 50, 50)
on conflict (id) do nothing;

-- 4. Posesión actual por libro y ubicación
--    (El stock que se sincroniza con nexoliterario.store es siempre location_id = 'depot-nexo')
create table if not exists public.stock_balances (
  book_id text references public.books(id) on delete cascade,
  location_id text references public.locations(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (book_id, location_id)
);

-- 5. Pedidos / Remitos / Ventas Store
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number text unique not null,
  channel text not null check (channel in ('LIBRERIA', 'STORE')),
  location_id text references public.locations(id),
  location_name text not null,
  status text not null check (status in ('BORRADOR', 'CONFIRMADO', 'DESPACHADO', 'LIQUIDADO', 'CANCELADO')),
  bookstore_pct numeric not null,
  nexo_pct numeric not null,
  author_pct numeric not null,
  total_units integer not null default 0,
  pvp_total integer not null default 0,
  bookstore_total integer not null default 0,
  nexo_total integer not null default 0,
  author_total integer not null default 0,
  notes text,
  external_ref text unique,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  book_id text references public.books(id),
  isbn text,
  title text not null,
  author text,
  type text,
  quantity integer not null,
  unit_price integer not null,
  subtotal integer not null,
  bookstore_amount integer not null,
  nexo_amount integer not null,
  author_amount integer not null
);

-- 6. Movimientos e historial de precios
create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  book_id text references public.books(id) on delete cascade,
  isbn text,
  book_title text not null,
  type text not null check (type in ('INGRESO', 'CONSIGNACION', 'DEVOLUCION', 'VENTA_LIBRERIA', 'VENTA_STORE', 'AJUSTE')),
  quantity integer not null,
  from_location_id text references public.locations(id),
  to_location_id text references public.locations(id),
  channel text,
  unit_price integer,
  user_email text,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  book_id text references public.books(id) on delete cascade,
  book_title text not null,
  previous_price integer not null,
  new_price integer not null,
  reason text,
  user_email text,
  created_at timestamptz not null default now()
);

-- 7. Presupuestos emitidos (compartidos en la nube)
create table if not exists public.quotes (
  id text primary key,
  tier text not null check (tier in ('BASICO', 'INTERMEDIO', 'PREMIUM')),
  author_name text not null,
  book_title text,
  validity_days integer not null default 20,
  edition_items jsonb not null default '[]'::jsonb,
  print_items jsonb not null default '[]'::jsonb,
  edition_total integer not null default 0,
  notes text,
  created_by text,
  created_at timestamptz not null default now()
);

-- 8. Logs de sincronización (Google Sheets + SitioSimple)
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  target text not null,
  action text not null,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

-- 8. Row Level Security (RLS)
alter table public.authorized_users enable row level security;
alter table public.books enable row level security;
alter table public.locations enable row level security;
alter table public.stock_balances enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.movements enable row level security;
alter table public.price_history enable row level security;
alter table public.quotes enable row level security;
alter table public.sync_logs enable row level security;

-- Usuarios autorizados: solo admin gestiona, cada usuario puede verificar si está activo
create policy "auth_users_select" on public.authorized_users for select using (public.is_authorized_user());
create policy "auth_users_admin_all" on public.authorized_users for all using (public.is_admin_user()) with check (public.is_admin_user());

-- Libros: lectura/escaneo para equipo, borrado/alta/precios ideales para admin (ajustar si operador edita)
create policy "books_read" on public.books for select using (public.is_authorized_user());
create policy "books_write" on public.books for all using (public.is_admin_user()) with check (public.is_admin_user());

create policy "locations_all" on public.locations for all using (public.is_authorized_user()) with check (public.is_authorized_user());
create policy "balances_all" on public.stock_balances for all using (public.is_authorized_user()) with check (public.is_authorized_user());
create policy "orders_all" on public.orders for all using (public.is_authorized_user()) with check (public.is_authorized_user());
create policy "order_items_all" on public.order_items for all using (public.is_authorized_user()) with check (public.is_authorized_user());
create policy "movements_all" on public.movements for all using (public.is_authorized_user()) with check (public.is_authorized_user());
create policy "price_history_read" on public.price_history for select using (public.is_authorized_user());
create policy "price_history_write" on public.price_history for insert with check (public.is_admin_user());
create policy "quotes_insert" on public.quotes for insert with check (public.is_authorized_user());
create policy "quotes_admin_select" on public.quotes for select using (public.is_admin_user());
create policy "quotes_admin_delete" on public.quotes for delete using (public.is_admin_user());
create policy "sync_logs_read" on public.sync_logs for select using (public.is_authorized_user());

-- 9. Permisos PostgreSQL para authenticated y service_role (las políticas RLS filtran las filas)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
grant execute on function public.is_authorized_user() to authenticated, service_role;
grant execute on function public.is_admin_user() to authenticated, service_role;

-- IMPORTANTE: reemplazar con TU correo de Google antes de ejecutar
-- insert into public.authorized_users (email, name, role, active)
-- values ('cardozo.aragon@gmail.com', 'Admin Nexo', 'admin', true);
