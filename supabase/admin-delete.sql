-- Run once in the Supabase SQL editor. This changes permissions only.
begin;
alter table public.plants enable row level security;
revoke delete on public.plants from public, anon;
grant delete on public.plants to authenticated;
drop policy if exists "gt delete guard" on public.plants;
create policy "gt delete guard" on public.plants as restrictive for delete to authenticated
using (auth.uid() = '6feee33a-e6da-424e-837b-f9ae50724176'::uuid);
drop policy if exists "gt admin delete" on public.plants;
create policy "gt admin delete" on public.plants for delete to authenticated
using (auth.uid() = '6feee33a-e6da-424e-837b-f9ae50724176'::uuid);
commit;