-- Entre dos. Solo la función entre-dos puede escribir o leer estos datos.
-- Configurar por separado el hash SHA-256 del fragmento aleatorio del enlace.
create table public.entre_dos_acceso (
  perfil text primary key check (perfil = 'perezoso'),
  huella text not null check (huella ~ '^[a-f0-9]{64}$')
);

create table public.momentos (
  id uuid primary key,
  autor text not null check (autor in ('panda','perezoso')),
  tipo text not null check (tipo in ('foto','historia')),
  texto text not null check (char_length(texto) <= 1000),
  imagen text unique check (imagen ~ '^[a-f0-9-]{36}\.jpg$'),
  creado timestamptz not null default now(),
  check (imagen is not null or btrim(texto) <> '')
);
create index momentos_fecha on public.momentos (tipo, creado desc);

create table public.momento_comentarios (
  id uuid primary key,
  momento uuid not null references public.momentos on delete cascade,
  autor text not null check (autor in ('panda','perezoso')),
  texto text not null check (char_length(texto) between 1 and 500 and btrim(texto) <> ''),
  creado timestamptz not null default now()
);
create index comentario_momento on public.momento_comentarios (momento,creado);

create table public.momento_corazones (
  momento uuid not null references public.momentos on delete cascade,
  autor text not null check (autor in ('panda','perezoso')),
  primary key (momento,autor)
);

alter table public.entre_dos_acceso enable row level security;
alter table public.momentos enable row level security;
alter table public.momento_comentarios enable row level security;
alter table public.momento_corazones enable row level security;
revoke all on public.entre_dos_acceso, public.momentos, public.momento_comentarios, public.momento_corazones
  from public, anon, authenticated;
grant select on public.entre_dos_acceso to service_role;
grant select, insert, delete on public.momentos, public.momento_comentarios, public.momento_corazones to service_role;
create policy sin_acceso_directo on public.entre_dos_acceso for all to anon, authenticated using (false) with check (false);
create policy sin_acceso_directo on public.momentos for all to anon, authenticated using (false) with check (false);
create policy sin_acceso_directo on public.momento_comentarios for all to anon, authenticated using (false) with check (false);
create policy sin_acceso_directo on public.momento_corazones for all to anon, authenticated using (false) with check (false);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('entre-dos','entre-dos',false,3145728,array['image/jpeg']);
