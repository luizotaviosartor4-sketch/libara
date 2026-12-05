-- =============================================================================
-- LIBARA — 0009 STORAGE (Supabase Storage)
-- Bucket público "products" para imagens; escrita apenas com products.write.
-- Bucket privado "documents" para comprovantes/anexos (ex.: contrato social).
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('products', 'products', true), ('documents', 'documents', false)
on conflict (id) do nothing;

-- Bucket público: arquivos servidos pela URL pública, sem política de listagem.
create policy "products: escrita equipe" on storage.objects for insert to authenticated
  with check (bucket_id = 'products' and public.has_permission('products.write'));
create policy "products: alteração equipe" on storage.objects for update to authenticated
  using (bucket_id = 'products' and public.has_permission('products.write'));
create policy "products: remoção equipe" on storage.objects for delete to authenticated
  using (bucket_id = 'products' and public.has_permission('products.write'));

-- documents/<customer_id>/arquivo — cliente acessa apenas a própria pasta
create policy "documents: cliente lê a própria pasta" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    (storage.foldername(name))[1] = public.current_customer_id()::text
    or public.has_permission('customers.read')));
create policy "documents: cliente envia na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (
    (storage.foldername(name))[1] = public.current_customer_id()::text
    or public.has_permission('customers.write')));
