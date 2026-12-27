-- Complemento para el proyecto que ya tiene supabase-guardarropa-setup.sql.
-- Solo la función nochevieja puede escribir desde la web. El panel lo consulta como administrador.
create table public.elecciones (
  guest_hash text not null check (guest_hash ~ '^[a-f0-9]{64}$'),
  destino text not null check (destino in ('ingrid','alejandro','ethan','ringo','cena')),
  seleccion jsonb not null,
  revision bigint not null check (revision > 0),
  actualizado timestamptz not null default now(),
  primary key (guest_hash, destino),
  check (case when destino = 'cena' then jsonb_typeof(seleccion) = 'array' and jsonb_array_length(seleccion) <= 9
    else jsonb_typeof(seleccion) = 'object' and seleccion ?& array['set','pin','x','y','size','personal'] end)
);
create index elecciones_recientes on public.elecciones (actualizado desc);

create table public.antojos (
  id uuid primary key,
  guest_hash text not null check (guest_hash ~ '^[a-f0-9]{64}$'),
  platillo text not null check (char_length(btrim(platillo)) between 1 and 500),
  enviado timestamptz not null default now()
);
create index antojos_recientes on public.antojos (enviado desc);
create index antojos_por_invitado on public.antojos (guest_hash, enviado desc);

alter table public.elecciones enable row level security;
alter table public.antojos enable row level security;
revoke all on public.elecciones, public.antojos from public, anon, authenticated;
-- Sin acceso directo, incluso si se conceden permisos accidentales a los clientes.
create policy sin_acceso_directo on public.elecciones as restrictive for all to anon, authenticated
  using (false) with check (false);
create policy sin_acceso_directo on public.antojos as restrictive for all to anon, authenticated
  using (false) with check (false);
grant select, insert, update on public.elecciones to service_role;
grant select, insert on public.antojos to service_role;

-- Una respuesta tardía o un reintento no puede sustituir una decisión posterior.
create function public.guardar_eleccion(p_guest text, p_destino text, p_seleccion jsonb, p_revision bigint)
returns void language sql security invoker set search_path = '' as $$
  insert into public.elecciones as e (guest_hash, destino, seleccion, revision)
    values (p_guest, p_destino, p_seleccion, p_revision)
  on conflict (guest_hash, destino) do update set
    seleccion = excluded.seleccion, revision = excluded.revision, actualizado = now()
    where e.revision < excluded.revision;
$$;
revoke all on function public.guardar_eleccion(text,text,jsonb,bigint) from public, anon, authenticated;
grant execute on function public.guardar_eleccion(text,text,jsonb,bigint) to service_role;

-- Resumen legible desde Table Editor. No se expone al sitio de invitados.
create or replace view public.nochevieja with (security_invoker = true) as
with resumen as (
  select guest_hash, actualizado, destino,
    case when destino = 'cena' then
      coalesce((select string_agg(case d when 'pastel' then 'Pastel de carne' when 'costillas' then 'Costillas BBQ'
        when 'salmon' then 'Salmón' when 'crema' then 'Crema de champiñones' when 'queso' then 'Dedos de queso'
        when 'caprese' then 'Ensalada caprese' else initcap(d) end, ', ' order by pos)
        from jsonb_array_elements_text(seleccion) with ordinality as menu(d,pos)), 'Barra vacía')
    else concat_ws(' · ',
      case seleccion->>'set' when 'base' then 'Original' when 'gala' then 'De gala' when 'invierno' then 'Invierno'
        else (select g.name from public.wardrobe_garments g where g.id = destino || '-' || (seleccion->>'set')) end,
      case when seleccion->>'personal' = 'true' then case destino when 'ingrid' then 'Pulsera' when 'alejandro' then 'Sombrero' end end,
      case seleccion->>'pin' when 'lazo' then 'Moño' when 'flor' then 'Flor' when 'estrella' then 'Estrella' end)
    end as detalle
  from public.elecciones
  union all
  select guest_hash, enviado, 'antojo', platillo from public.antojos
)
select left(guest_hash,12) as navegador, max(actualizado) as ultima_actividad,
  string_agg(detalle, E'\n' order by actualizado desc) filter (where destino='antojo') as antojos,
  max(detalle) filter (where destino='cena') as cena,
  max(detalle) filter (where destino='ingrid') as ingrid,
  max(detalle) filter (where destino='alejandro') as alejandro,
  max(detalle) filter (where destino='ethan') as ethan,
  max(detalle) filter (where destino='ringo') as ringo
from resumen group by guest_hash order by ultima_actividad desc;
revoke all on public.nochevieja from public, anon, authenticated;
