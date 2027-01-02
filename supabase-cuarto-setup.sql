-- Tres peluches compartidos. El conjunto de día sigue en casa_compartida.
create table public.cuarto_peluches (
  peluche text primary key check (peluche in ('ingrid','ethan','alejandro')),
  actividad text not null default 'despierto' check (actividad in ('despierto','dormido','orando','trabajando')),
  pijama boolean not null default false,
  mensaje text check (char_length(mensaje) <= 120 and mensaje ~ '[^[:space:]]'),
  version bigint not null default 1
);
alter table public.cuarto_peluches enable row level security;
revoke all on public.cuarto_peluches from public, anon, authenticated;
grant select, update (actividad, pijama, mensaje) on public.cuarto_peluches to anon, authenticated;
create policy leer_cuarto on public.cuarto_peluches
  for select to anon, authenticated using (true);
create policy cuidar_peluches on public.cuarto_peluches
  for update to anon, authenticated
  using (peluche in ('ingrid','ethan','alejandro'))
  with check (peluche in ('ingrid','ethan','alejandro'));

-- La versión ordena respuestas y eventos que lleguen en distinto orden.
create function public.version_cuarto() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.actividad = 'dormido' and new.actividad = 'despierto'
     and new.mensaje is not distinct from old.mensaje then
    new.mensaje := null;
  end if;
  new.version := old.version + 1;
  return new;
end $$;
revoke all on function public.version_cuarto() from public, anon, authenticated;
create trigger version_cuarto before update on public.cuarto_peluches
  for each row execute function public.version_cuarto();

insert into public.cuarto_peluches (peluche) values ('ingrid'),('ethan'),('alejandro');
alter publication supabase_realtime add table public.cuarto_peluches;
