-- Run this in Supabase SQL Editor for the NYX project.
-- Creates a private bucket. Each user's objects must live under a folder
-- named exactly as their auth.uid(). No public object access is granted.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'nyx-vault',
  'nyx-vault',
  false,
  104857600,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/avif',
        'video/mp4','video/quicktime','video/webm','video/x-m4v']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "NYX users can view their own memories" on storage.objects;
create policy "NYX users can view their own memories"
on storage.objects for select to authenticated
using (bucket_id = 'nyx-vault' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "NYX users can upload their own memories" on storage.objects;
create policy "NYX users can upload their own memories"
on storage.objects for insert to authenticated
with check (bucket_id = 'nyx-vault' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "NYX users can update their own memories" on storage.objects;
create policy "NYX users can update their own memories"
on storage.objects for update to authenticated
using (bucket_id = 'nyx-vault' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'nyx-vault' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "NYX users can delete their own memories" on storage.objects;
create policy "NYX users can delete their own memories"
on storage.objects for delete to authenticated
using (bucket_id = 'nyx-vault' and (storage.foldername(name))[1] = auth.uid()::text);
