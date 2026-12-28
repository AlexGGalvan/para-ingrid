-- Primera migración del guardarropa. Aplicar una sola vez en el SQL Editor.
-- Los bocetos son públicos. Los pedidos sin cuenta pasan por la función tianguis.
begin;

create table public.wardrobe_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'guest' check (role in ('guest','admin'))
);

create table public.wardrobe_plushies (
  id text primary key,
  name text not null,
  base_asset text not null
);

create table public.wardrobe_garments (
  id text primary key,
  plush_id text not null references public.wardrobe_plushies(id),
  slot text not null check (slot in ('conjunto','superior','inferior','calzado','accesorio')),
  name text not null check (length(btrim(name)) between 1 and 80),
  asset text not null check (asset ~ '^assets/guardarropa/[a-z0-9_-]+\.(webp|png)$'),
  unique (id, plush_id, slot)
);

insert into public.wardrobe_plushies (id, name, base_asset) values
  ('ethan','Ethan','assets/elefante.webp'),
  ('ingrid','Ingrid','assets/panda.webp'),
  ('alejandro','Alejandro','assets/perezoso.webp'),
  ('ringo','Ringo','assets/ringo.webp');

insert into public.wardrobe_garments (id, plush_id, slot, name, asset) values
  ('ethan-gala','ethan','conjunto','Tirantes de bosque','assets/guardarropa/ethan-gala.webp'),
  ('ingrid-gala','ingrid','conjunto','Medianoche de terciopelo','assets/guardarropa/ingrid-gala.webp'),
  ('alejandro-gala','alejandro','conjunto','Un minuto antes de las doce','assets/guardarropa/alejandro-gala.webp'),
  ('ringo-gala','ringo','conjunto','Brindis de invierno','assets/guardarropa/ringo-gala.webp');

insert into public.wardrobe_garments (id, plush_id, slot, name, asset) values
  ('ethan-invierno','ethan','conjunto','Copos de cielo','assets/guardarropa/ethan-invierno.webp'),
  ('ingrid-invierno','ingrid','conjunto','Invierno de fresa','assets/guardarropa/ingrid-invierno.webp'),
  ('alejandro-invierno','alejandro','conjunto','Canela y miel','assets/guardarropa/alejandro-invierno.webp'),
  ('ringo-invierno','ringo','conjunto','Copo de arándano','assets/guardarropa/ringo-invierno.webp'),
  ('ingrid-zafiro','ingrid','conjunto','Flores de zafiro','assets/guardarropa/ingrid-zafiro.webp'),
  ('ethan-cuadros','ethan','conjunto','Cuadritos de invierno','assets/guardarropa/ethan-cuadros.webp'),
  ('alejandro-celeste','alejandro','conjunto','Royal Blue','assets/guardarropa/alejandro-celeste.webp')
on conflict (id) do nothing;

create table public.wardrobe_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.wardrobe_members(user_id) on delete cascade,
  plush_id text not null references public.wardrobe_plushies(id),
  name text not null check (length(btrim(name)) between 1 and 60),
  worn boolean not null default false,
  unique (id, user_id, plush_id),
  unique (user_id, plush_id, name)
);
create unique index wardrobe_one_worn on public.wardrobe_outfits(user_id, plush_id) where worn;

create table public.wardrobe_items (
  outfit_id uuid not null,
  user_id uuid not null default auth.uid(),
  plush_id text not null,
  slot text not null,
  garment_id text not null,
  primary key (outfit_id, slot),
  foreign key (outfit_id, user_id, plush_id)
    references public.wardrobe_outfits(id, user_id, plush_id) on delete cascade,
  foreign key (garment_id, plush_id, slot)
    references public.wardrobe_garments(id, plush_id, slot)
);
-- Un conjunto entero ocupa ambas mitades. Los accesorios siguen siendo opcionales.
create unique index wardrobe_top on public.wardrobe_items(outfit_id) where slot in ('conjunto','superior');
create unique index wardrobe_bottom on public.wardrobe_items(outfit_id) where slot in ('conjunto','inferior');

create table public.wardrobe_orders (
  id uuid primary key,
  user_id uuid default auth.uid() references public.wardrobe_members(user_id) on delete cascade,
  guest_hash text,
  plush_id text not null references public.wardrobe_plushies(id),
  slot text not null check (slot in ('conjunto','superior','inferior','calzado','accesorio')),
  image_path text not null unique,
  instructions text not null default '' check (length(instructions) <= 500),
  status text not null default 'recibido' check (status in ('recibido','preparando','en_camino','entregado')),
  garment_id text,
  created_at timestamptz not null default now(),
  opened boolean not null default false,
  constraint wardrobe_orders_source check (
    (user_id is not null and guest_hash is null and
     image_path ~ ('^' || user_id::text || '/' || id::text || '\.(jpg|jpeg|png|webp|heic|heif)$'))
    or
    (user_id is null and guest_hash is not null and guest_hash ~ '^[0-9a-f]{64}$' and
     image_path ~ ('^tianguis/' || id::text || '\.(jpg|png|webp)$'))
  ),
  check ((status = 'entregado') = (garment_id is not null)),
  check (not opened or status = 'entregado'),
  foreign key (garment_id, plush_id, slot)
    references public.wardrobe_garments(id, plush_id, slot)
);
create index wardrobe_user_orders on public.wardrobe_orders(user_id, created_at desc);

create index wardrobe_guest_orders on public.wardrobe_orders(guest_hash, created_at desc)
  where guest_hash is not null;

-- Primer estado de la cena. Cada invitado conserva su propia sala.
create table public.wardrobe_dinners (
  user_id uuid primary key default auth.uid() references public.wardrobe_members(user_id) on delete cascade,
  decorations text[] not null default '{}',
  dishes text[] not null default '{}',
  phase text not null default 'sala' check (phase in ('sala','mesa','medianoche')),
  check (cardinality(decorations) <= 30 and cardinality(dishes) <= 30)
);
create table public.wardrobe_seats (
  user_id uuid not null default auth.uid() references public.wardrobe_dinners(user_id) on delete cascade,
  seat smallint not null check (seat between 1 and 4),
  plush_id text not null references public.wardrobe_plushies(id),
  primary key (user_id, seat),
  unique (user_id, plush_id)
);

-- Quitar los permisos automáticos antes de habilitar el acceso de la aplicación.
revoke all on public.wardrobe_members, public.wardrobe_plushies, public.wardrobe_garments,
  public.wardrobe_outfits, public.wardrobe_items, public.wardrobe_orders,
  public.wardrobe_dinners, public.wardrobe_seats from public, anon, authenticated;

alter table public.wardrobe_members enable row level security;
grant select on public.wardrobe_members to authenticated;
create policy wardrobe_my_membership on public.wardrobe_members for select to authenticated
  using (user_id = (select auth.uid()));

alter table public.wardrobe_plushies enable row level security;
alter table public.wardrobe_garments enable row level security;
grant select on public.wardrobe_plushies, public.wardrobe_garments to anon, authenticated;
create policy wardrobe_catalog_plushies on public.wardrobe_plushies for select to anon, authenticated using (true);
create policy wardrobe_catalog_clothes on public.wardrobe_garments for select to anon, authenticated using (true);
grant insert, update on public.wardrobe_garments to authenticated;
create policy wardrobe_designers on public.wardrobe_garments for all to authenticated
  using (exists (select 1 from public.wardrobe_members where role = 'admin'));

do $$
declare t text;
begin
  foreach t in array array['wardrobe_outfits','wardrobe_items','wardrobe_dinners','wardrobe_seats'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy wardrobe_own on public.%I for all to authenticated
      using (user_id = (select auth.uid()) and exists (select 1 from public.wardrobe_members))', t);
  end loop;
end $$;

-- Bucket nuevo y privado. Un conflicto de nombre cancela toda la migración.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-requests','wardrobe-requests',false, 8388608,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif']);

create policy wardrobe_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe-requests'
    and exists (select 1 from public.wardrobe_members)
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|heic|heif)$'));
create policy wardrobe_private_images on storage.objects for select to authenticated
  using (bucket_id = 'wardrobe-requests' and exists (
    select 1 from public.wardrobe_members m
    where m.role = 'admin' or (storage.objects.owner_id = m.user_id::text and split_part(storage.objects.name,'/',1) = m.user_id::text)
  ));

alter table public.wardrobe_orders enable row level security;
grant select on public.wardrobe_orders to authenticated;
grant insert (id, plush_id, slot, image_path, instructions) on public.wardrobe_orders to authenticated;
grant update (status, garment_id, opened) on public.wardrobe_orders to authenticated;
create policy wardrobe_read_orders on public.wardrobe_orders for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.wardrobe_members where role = 'admin'));
create policy wardrobe_place_order on public.wardrobe_orders for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from storage.objects o where o.bucket_id = 'wardrobe-requests'
      and o.name = image_path and o.owner_id = (select auth.uid())::text
  ));
create policy wardrobe_manage_orders on public.wardrobe_orders for update to authenticated
  using (exists (select 1 from public.wardrobe_members where role = 'admin'));
create policy wardrobe_open_parcel on public.wardrobe_orders for update to authenticated
  using (user_id = (select auth.uid()) and status = 'entregado' and not opened)
  with check (user_id = (select auth.uid()) and status = 'entregado' and opened);

-- Quien abre el paquete solo puede marcarlo como abierto, sin cambiar la prenda.
create function public.wardrobe_guard_delivery() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'authenticated' and
     (old.garment_id is distinct from new.garment_id or old.status <> new.status)
     and not exists (select 1 from public.wardrobe_members where user_id = auth.uid() and role = 'admin') then
    raise exception 'Solo el taller puede cambiar la entrega' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.wardrobe_guard_delivery() from public, anon, authenticated;
create trigger wardrobe_guard_delivery before update on public.wardrobe_orders
  for each row execute function public.wardrobe_guard_delivery();
commit;
