-- Después de supabase-nochevieja-setup.sql. La casa tiene un solo estado compartido.
-- No se replican claves de navegadores, textos ni rutas de Storage por el canal.
create table public.casa_compartida (
  destino text primary key check (destino in ('ingrid','alejandro','ethan','ringo','cena','antojos','pedidos')),
  seleccion jsonb,
  version bigint not null default 1 check (version > 0),
  actualizado timestamptz not null default clock_timestamp()
);
alter table public.casa_compartida enable row level security;
revoke all on public.casa_compartida from public, anon, authenticated;
grant select on public.casa_compartida to anon, authenticated;
create policy leer_casa on public.casa_compartida for select to anon, authenticated using (true);
grant select, insert, update on public.casa_compartida to service_role;

-- Solo se comparten envíos hechos desde la interfaz que informa del acceso por enlace.
alter table public.antojos add column compartido boolean not null default false;
alter table public.wardrobe_orders add column compartido boolean not null default false;
alter table public.wardrobe_orders add constraint solo_pedidos_invitados check (not compartido or guest_hash is not null);

create function public.actualizar_casa() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  clave text;
  valor jsonb;
begin
  if tg_table_name = 'elecciones' then
    clave := new.destino;
    valor := new.seleccion;
  else
    if tg_op = 'INSERT' then
      if not new.compartido then return null; end if;
    elsif tg_op = 'DELETE' then
      if not old.compartido then return null; end if;
    elsif not (old.compartido or new.compartido) then
      return null;
    end if;
    clave := case when tg_table_name = 'antojos' then 'antojos' else 'pedidos' end;
  end if;
  insert into public.casa_compartida as casa(destino, seleccion) values (clave,valor)
  on conflict (destino) do update set seleccion = excluded.seleccion,
    version = casa.version + 1, actualizado = clock_timestamp();
  return null;
end $$;
revoke all on function public.actualizar_casa() from public, anon, authenticated;

create trigger compartir_eleccion after insert or update on public.elecciones
  for each row execute function public.actualizar_casa();
create trigger compartir_antojo after insert or update or delete on public.antojos
  for each row execute function public.actualizar_casa();
create trigger compartir_pedido after insert or update or delete on public.wardrobe_orders
  for each row execute function public.actualizar_casa();

-- Al migrar cuenta la hora del servidor, no el reloj de cada teléfono.
insert into public.casa_compartida(destino,seleccion,actualizado)
  select distinct on (destino) destino, seleccion, actualizado from public.elecciones
  order by destino, actualizado desc, revision desc
  on conflict do nothing;

alter publication supabase_realtime add table public.casa_compartida;
