-- Migração Clinicorp → clinica-app
-- Rodar no Supabase SQL Editor

ALTER TABLE pacientes
  ADD COLUMN IF NOT EXISTS clinicorp_id text,
  ADD COLUMN IF NOT EXISTS prontuario int,
  ADD COLUMN IF NOT EXISTS cpf text,
  ADD COLUMN IF NOT EXISTS rg text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS estado_civil text,
  ADD COLUMN IF NOT EXISTS profissao text,
  ADD COLUMN IF NOT EXISTS como_conheceu text,
  ADD COLUMN IF NOT EXISTS cep text,
  ADD COLUMN IF NOT EXISTS endereco text,
  ADD COLUMN IF NOT EXISTS bairro text,
  ADD COLUMN IF NOT EXISTS cidade text,
  ADD COLUMN IF NOT EXISTS estado text;

CREATE UNIQUE INDEX IF NOT EXISTS pacientes_clinicorp_id_idx ON pacientes (clinica_id, clinicorp_id);

CREATE TABLE IF NOT EXISTS paciente_orcamentos (
  id text PRIMARY KEY,
  clinica_id uuid NOT NULL,
  paciente_id text NOT NULL,
  data timestamptz,
  status text,
  valor numeric,
  procedimentos jsonb DEFAULT '[]',
  responsavel text,
  raw jsonb,
  criado_em timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS paciente_financeiro (
  id text PRIMARY KEY,
  clinica_id uuid NOT NULL,
  paciente_id text NOT NULL,
  data timestamptz,
  descricao text,
  valor numeric,
  forma_pagamento text,
  parcelas int,
  status text,
  itens jsonb DEFAULT '[]',
  raw jsonb,
  criado_em timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS paciente_agendamentos (
  id text PRIMARY KEY,
  clinica_id uuid NOT NULL,
  paciente_id text NOT NULL,
  data date,
  hora_inicio text,
  hora_fim text,
  status text,
  profissional text,
  procedimentos text,
  categoria text,
  categoria_cor text,
  cancelado boolean DEFAULT false,
  raw jsonb,
  criado_em timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS paciente_orcamentos_pac_idx ON paciente_orcamentos (paciente_id);
CREATE INDEX IF NOT EXISTS paciente_financeiro_pac_idx ON paciente_financeiro (paciente_id);
CREATE INDEX IF NOT EXISTS paciente_agendamentos_pac_idx ON paciente_agendamentos (paciente_id);

ALTER TABLE paciente_orcamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE paciente_financeiro ENABLE ROW LEVEL SECURITY;
ALTER TABLE paciente_agendamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "paciente_orcamentos_clinica" ON paciente_orcamentos FOR ALL
  USING (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'))
  WITH CHECK (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'));

CREATE POLICY "paciente_financeiro_clinica" ON paciente_financeiro FOR ALL
  USING (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'))
  WITH CHECK (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'));

CREATE POLICY "paciente_agendamentos_clinica" ON paciente_agendamentos FOR ALL
  USING (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'))
  WITH CHECK (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'));
