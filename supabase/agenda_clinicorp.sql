-- Agenda estilo Clinicorp
ALTER TABLE agendamentos
  ADD COLUMN IF NOT EXISTS tipo text DEFAULT 'consulta',
  ADD COLUMN IF NOT EXISTS hora_fim text,
  ADD COLUMN IF NOT EXISTS paciente_id text,
  ADD COLUMN IF NOT EXISTS profissional text,
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS categoria_cor text,
  ADD COLUMN IF NOT EXISTS obs text,
  ADD COLUMN IF NOT EXISTS marcadores jsonb DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS origem text,
  ADD COLUMN IF NOT EXISTS clinicorp_id text,
  ADD COLUMN IF NOT EXISTS criado_em timestamptz DEFAULT now();

CREATE INDEX IF NOT EXISTS agendamentos_date_idx ON agendamentos (clinica_id, date);
