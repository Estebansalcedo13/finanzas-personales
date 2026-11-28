-- Migración 2: categorías, presupuestos, recurrentes y metas
-- Ejecuta este script en Supabase > SQL Editor (es seguro ejecutarlo varias veces)

create table if not exists public.categorias (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null check (length(trim(nombre)) between 1 and 40),
  tipo       text not null check (tipo in ('ingreso', 'gasto')),
  color      text not null default '#257de0' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (user_id, tipo, nombre)
);

create table if not exists public.presupuestos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  categoria  text not null,
  monto      numeric(14,2) not null check (monto > 0),
  created_at timestamptz not null default now(),
  unique (user_id, categoria)
);

create table if not exists public.recurrentes (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo            text not null check (tipo in ('ingreso', 'gasto')),
  categoria       text not null,
  descripcion     text,
  monto           numeric(14,2) not null check (monto > 0),
  dia             smallint not null check (dia between 1 and 31),
  activo          boolean not null default true,
  desde           date not null default current_date,
  ultimo_generado date,
  created_at      timestamptz not null default now()
);

create table if not exists public.metas (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre       text not null check (length(trim(nombre)) between 1 and 60),
  objetivo     numeric(14,2) not null check (objetivo > 0),
  ahorrado     numeric(14,2) not null default 0 check (ahorrado >= 0),
  fecha_limite date,
  created_at   timestamptz not null default now()
);

alter table public.movimientos
  add column if not exists recurrente_id uuid references public.recurrentes(id) on delete set null;

-- Seguridad: cada usuario solo ve y modifica lo suyo; los anónimos no tienen acceso
do $$
declare t text;
begin
  foreach t in array array['categorias', 'presupuestos', 'recurrentes', 'metas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "propios" on public.%I', t);
    execute format('create policy "propios" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
