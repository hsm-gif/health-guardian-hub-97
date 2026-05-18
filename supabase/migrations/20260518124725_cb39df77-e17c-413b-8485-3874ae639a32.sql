
insert into storage.buckets (id, name, public)
values ('chat-attachments', 'chat-attachments', true)
on conflict (id) do nothing;

-- Public read (bucket is public, but explicit policy too)
create policy "chat attachments public read"
on storage.objects for select
using (bucket_id = 'chat-attachments');

-- Authenticated users can upload into their own user-id folder
create policy "chat attachments user upload"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'chat-attachments'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "chat attachments user update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'chat-attachments'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "chat attachments user delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'chat-attachments'
  and auth.uid()::text = (storage.foldername(name))[1]
);
