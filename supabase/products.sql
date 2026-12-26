-- PRODUCTS MODULE: products shown on the About page ("Introducing our products").
-- Admin adds title, short description, image and page URL.
create table if not exists public.products (
  id text primary key,
  title text not null,
  description text not null default '',
  image_url text not null default '',
  page_url text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.products enable row level security;

drop policy if exists "Allow anon read/write products" on public.products;
create policy "Allow anon read/write products" on public.products for all using (true) with check (true);

grant select, insert, update, delete on public.products to anon, authenticated;

-- Live updates: push product changes to every open device.
do $$ begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';
