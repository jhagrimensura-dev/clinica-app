alter table contas_pagar
  add column if not exists tipo text default 'fixo',
  add column if not exists competencia text,
  add column if not exists forma_pagamento text,
  add column if not exists conta text,
  add column if not exists fornecedor text,
  add column if not exists observacoes text,
  add column if not exists parcela text,
  add column if not exists recorrente_id text,
  add column if not exists origem text,
  add column if not exists clinicorp_id text;

create index if not exists contas_pagar_venc_idx on contas_pagar (clinica_id, vencimento);
create index if not exists contas_pagar_pago_idx on contas_pagar (clinica_id, pago_em);

create table if not exists contas_recorrentes (
  id text primary key,
  clinica_id uuid not null,
  nome text not null,
  valor numeric default 0,
  categoria text,
  tipo text default 'fixo',
  dia int not null,
  inicio text not null,
  fim text,
  forma_pagamento text,
  conta text,
  fornecedor text,
  ativo boolean default true,
  clinicorp_id text,
  criado_em timestamptz default now()
);

alter table contas_recorrentes enable row level security;
drop policy if exists "contas_recorrentes_clinica" on contas_recorrentes;
create policy "contas_recorrentes_clinica" on contas_recorrentes for all to authenticated using (true) with check (true);
