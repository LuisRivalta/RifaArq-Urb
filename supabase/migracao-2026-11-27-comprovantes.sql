-- Migração 2026-11-27: restringe tipos e nomes aceitos no bucket de comprovantes.
-- Idempotente: pode rodar mais de uma vez no SQL Editor do Supabase.

-- Só fotos (JPG, PNG, WEBP, HEIC/HEIF) e PDF; nada de SVG. Limite de 5 MB.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'],
       file_size_limit = 5242880
 where id = 'comprovantes';

-- Upload só com nome <uuid>.<ext conhecida>, que é o que o app gera.
drop policy if exists comprovantes_insert on storage.objects;
create policy comprovantes_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'comprovantes'
    and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$'
  );

-- Arquivos são imutáveis: sem política de UPDATE.
drop policy if exists comprovantes_update on storage.objects;
