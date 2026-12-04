CREATE TABLE IF NOT EXISTS instagram_stories (
  id text PRIMARY KEY,
  clinica_id uuid NOT NULL,
  publicado_em timestamptz NOT NULL,
  media_type text,
  permalink text,
  thumbnail_url text,
  views integer DEFAULT 0,
  reach integer DEFAULT 0,
  replies integer DEFAULT 0,
  shares integer DEFAULT 0,
  follows integer DEFAULT 0,
  profile_visits integer DEFAULT 0,
  total_interactions integer DEFAULT 0,
  tap_forward integer DEFAULT 0,
  tap_back integer DEFAULT 0,
  tap_exit integer DEFAULT 0,
  swipe_forward integer DEFAULT 0,
  atualizado_em timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS instagram_stories_clinica_idx ON instagram_stories (clinica_id, publicado_em);

ALTER TABLE instagram_stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "instagram_stories_clinica" ON instagram_stories;
CREATE POLICY "instagram_stories_clinica" ON instagram_stories FOR ALL
  USING (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'))
  WITH CHECK (clinica_id::text = auth.uid()::text OR clinica_id::text = (auth.jwt()->'user_metadata'->>'clinica_id'));
