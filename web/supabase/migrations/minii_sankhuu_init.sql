-- Миний санхүү: бусад аппаас тусгаарласан схем. Зөвхөн шифрлэсэн мэдээлэл, түлхүүрийн хэш хадгална.
create schema minii_sankhuu;
revoke all on schema minii_sankhuu from public;

create table minii_sankhuu.users (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  auth_hash text not null,
  recovery_hash text not null,
  key_password text not null,
  key_recovery text not null,
  created_at timestamptz not null default now()
);
create table minii_sankhuu.sessions (
  token_hash text primary key,
  user_id uuid not null references minii_sankhuu.users(id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_user on minii_sankhuu.sessions(user_id);
create table minii_sankhuu.vaults (
  user_id uuid primary key references minii_sankhuu.users(id) on delete cascade,
  version integer not null default 1,
  data text not null,
  updated_at timestamptz not null default now()
);
create table minii_sankhuu.attempts (
  key text not null,
  slot timestamptz not null,
  count integer not null default 1,
  primary key (key, slot)
);

-- Edge function энэ эрхээр ажиллана: бусад схемд хүрэхгүй.
create role minii_sankhuu_app nologin;
grant minii_sankhuu_app to postgres;
grant usage on schema minii_sankhuu to minii_sankhuu_app;
grant select, insert, update, delete on all tables in schema minii_sankhuu to minii_sankhuu_app;
alter table minii_sankhuu.users enable row level security;
alter table minii_sankhuu.sessions enable row level security;
alter table minii_sankhuu.vaults enable row level security;
alter table minii_sankhuu.attempts enable row level security;
create policy app on minii_sankhuu.users to minii_sankhuu_app using (true) with check (true);
create policy app on minii_sankhuu.sessions to minii_sankhuu_app using (true) with check (true);
create policy app on minii_sankhuu.vaults to minii_sankhuu_app using (true) with check (true);
create policy app on minii_sankhuu.attempts to minii_sankhuu_app using (true) with check (true);
