-- Alertas de Retorno (estilo Clinicorp)
CREATE TABLE IF NOT EXISTS alertas_retorno (
  id text PRIMARY KEY,
  clinica_id uuid NOT NULL,
  paciente_id text,
  paciente text NOT NULL,
  telefone text,
  profissional text,
  motivo text,
  retornar_em text,
  data date NOT NULL,
  obs text,
  status text DEFAULT 'pendente',
  origem text DEFAULT 'app',
  clinicorp_id text,
  criado_em timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS alertas_retorno_clinica_idx ON alertas_retorno (clinica_id, status, data);

ALTER TABLE alertas_retorno ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "alertas_retorno_clinica" ON alertas_retorno;
CREATE POLICY "alertas_retorno_clinica" ON alertas_retorno FOR ALL
  USING (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'))
  WITH CHECK (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'));

ALTER PUBLICATION supabase_realtime ADD TABLE alertas_retorno;
