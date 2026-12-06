// Esquema do banco do App CBLP (Postgres / Supabase).
// Fonte única: o servidor aplica este SQL num banco vazio, e `npm run db:migration` grava o mesmo texto
// em supabase/migrations para quem usa a CLI do Supabase. Um teste garante que os dois não divergem.
export const SCHEMA_SQL = `
-- Registros do app: uma linha por item de cada coleção (pessoas, demandas, treinos...).
-- "seq" cresce a cada gravação: cada instância do servidor busca só o que mudou desde a última leitura.
create sequence if not exists cblp_seq;

create table if not exists records (
  collection text not null,
  id text not null,
  data jsonb not null,
  seq bigint not null default nextval('cblp_seq'),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists records_seq_idx on records (seq);

-- Arquivos enviados (o conteúdo fica no Supabase Storage).
create table if not exists files (
  id text primary key,
  owner_id text not null,
  name text not null,
  mime text not null,
  size bigint not null,
  status text not null default 'pendente',
  created_at timestamptz not null default now()
);

-- Códigos de acesso por e-mail (guardados só como hash) e limites de tentativas.
create table if not exists auth_codes (
  email text primary key,
  hash text not null,
  expires_at timestamptz not null,
  tries integer not null default 0,
  sent_at timestamptz not null
);
create table if not exists rate_hits (
  key text primary key,
  hits integer not null,
  window_start timestamptz not null
);

-- A auditoria é só de inclusão: o banco recusa alterar ou apagar esses registros.
create or replace function records_audit_guard() returns trigger language plpgsql as $$
begin
  if (old.collection = 'audit') then
    raise exception 'registros de auditoria não podem ser alterados';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists records_audit_guard on records;
create trigger records_audit_guard before update or delete on records
  for each row execute function records_audit_guard();

-- Supabase expõe o schema public pela API REST. Estas tabelas só são acessadas pelo servidor do app:
-- RLS ligado sem nenhuma política e permissões retiradas dos papéis públicos.
alter table records enable row level security;
alter table files enable row level security;
alter table auth_codes enable row level security;
alter table rate_hits enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on records, files, auth_codes, rate_hits from anon, authenticated;
    revoke all on sequence cblp_seq from anon, authenticated;
  end if;
end $$;

-- Bucket privado para documentos e vídeos (só quando o banco é um projeto Supabase).
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('arquivos', 'arquivos', false, 104857600,
      array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/webm'])
    on conflict (id) do nothing;
  end if;
end $$;
`
