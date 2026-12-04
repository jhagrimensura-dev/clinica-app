ALTER TABLE instagram_stories ADD COLUMN IF NOT EXISTS legenda text;
ALTER TABLE instagram_stories ADD COLUMN IF NOT EXISTS imagem_path text;
INSERT INTO storage.buckets (id, name, public) VALUES ('stories','stories',false) ON CONFLICT (id) DO NOTHING;
