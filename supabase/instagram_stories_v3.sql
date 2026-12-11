alter table instagram_stories add column if not exists video_path text;

drop policy if exists "Stories leitura autenticados" on storage.objects;
create policy "Stories leitura autenticados" on storage.objects
  for select to authenticated using (bucket_id = 'stories');
