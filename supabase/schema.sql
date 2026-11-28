-- Ejecuta este script en Supabase > SQL Editor

create table if not exists public.movimientos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo        text not null check (tipo in ('ingreso', 'gasto')),
  categoria   text not null,
  descripcion text,
  monto       numeric(14,2) not null check (monto > 0),
  fecha       date not null default current_date,
  created_at  timestamptz not null default now()
);

create index if not exists movimientos_user_fecha_idx
  on public.movimientos (user_id, fecha desc);

-- Seguridad: cada usuario solo ve y modifica sus propios movimientos
alter table public.movimientos enable row level security;

drop policy if exists "ver propios" on public.movimientos;
create policy "ver propios" on public.movimientos
  for select using (auth.uid() = user_id);

drop policy if exists "crear propios" on public.movimientos;
create policy "crear propios" on public.movimientos
  for insert with check (auth.uid() = user_id);

drop policy if exists "editar propios" on public.movimientos;
create policy "editar propios" on public.movimientos
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "borrar propios" on public.movimientos;
create policy "borrar propios" on public.movimientos
  for delete using (auth.uid() = user_id);

-- Permisos: solo usuarios con sesión iniciada (RLS filtra por dueño)
revoke all on public.movimientos from anon;
grant select, insert, update, delete on public.movimientos to authenticated;
