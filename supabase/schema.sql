-- =============================================================================
-- HaatBazaar Production Database Schema & Row Level Security (Supabase Postgres)
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES (Linked to auth.users, stores RBAC role)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  phone text,
  role text not null default 'customer' check (role in ('customer', 'seller', 'admin')),
  avatar_url text,
  email_verified boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists phone text,
  add column if not exists role text not null default 'customer',
  add column if not exists avatar_url text,
  add column if not exists email_verified boolean not null default false,
  add column if not exists status text not null default 'active',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Helper function to check admin role without RLS recursion
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

-- Automatically create a profile row on auth.users signup (always starts as customer)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, email_verified, role)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(new.email, '@', 1)
    ),
    coalesce(new.email_confirmed_at is not null, false),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admin users from escalating their own role or status
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_self_escalation on public.profiles;
create trigger trg_prevent_role_self_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- -----------------------------------------------------------------------------
-- 2. ADDRESSES
-- -----------------------------------------------------------------------------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null,
  street text not null,
  city text not null,
  province text not null,
  postal_code text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.addresses
  add column if not exists user_id uuid references public.profiles (id) on delete cascade;
create index if not exists idx_addresses_user_id on public.addresses (user_id);

-- -----------------------------------------------------------------------------
-- 3. SELLERS
-- -----------------------------------------------------------------------------
create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  store_name text not null,
  store_slug text not null unique,
  description text not null default '',
  logo_url text,
  banner_url text,
  phone text not null,
  email text not null,
  pan_number text not null,
  business_registration_number text,
  location_city text not null,
  location_province text not null,
  bank_details jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  rating numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  total_sales integer not null default 0,
  revenue numeric(12, 2) not null default 0,
  commission_rate numeric(5, 2) not null default 10,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. CATEGORIES
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  icon_name text not null default 'Boxes',
  image_url text,
  display_order integer not null default 0,
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. PRODUCTS
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  seller_store_name text not null,
  title text not null,
  slug text not null,
  description text not null default '',
  category_id uuid references public.categories (id) on delete set null,
  category_name text not null default 'General',
  brand text not null default '',
  price numeric(12, 2) not null check (price >= 0),
  discount_price numeric(12, 2) check (discount_price is null or discount_price >= 0),
  images jsonb not null default '[]'::jsonb,
  stock integer not null default 0 check (stock >= 0),
  condition text not null default 'New' check (condition in ('New', 'Used')),
  specifications jsonb not null default '[]'::jsonb,
  location_city text not null default 'Kathmandu',
  location_province text not null default 'Bagmati Province',
  is_available boolean not null default true,
  is_featured boolean not null default false,
  is_trending boolean not null default false,
  is_latest boolean not null default true,
  is_best_seller boolean not null default false,
  approval_status text not null default 'pending' check (approval_status in ('approved', 'pending', 'rejected')),
  rating numeric(3, 2) not null default 0,
  review_count integer not null default 0,
  views_count integer not null default 0,
  sales_count integer not null default 0,
  delivery_time_days integer default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure legacy/partial public.products tables have all required columns before creating indexes & policies
alter table public.products
  add column if not exists seller_id uuid references public.sellers (id) on delete cascade,
  add column if not exists seller_store_name text not null default '',
  add column if not exists title text not null default '',
  add column if not exists slug text not null default '',
  add column if not exists description text not null default '',
  add column if not exists category_id uuid references public.categories (id) on delete set null,
  add column if not exists category_name text not null default 'General',
  add column if not exists brand text not null default '',
  add column if not exists price numeric(12, 2) not null default 0,
  add column if not exists discount_price numeric(12, 2),
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists stock integer not null default 0,
  add column if not exists condition text not null default 'New',
  add column if not exists specifications jsonb not null default '[]'::jsonb,
  add column if not exists location_city text not null default 'Kathmandu',
  add column if not exists location_province text not null default 'Bagmati Province',
  add column if not exists is_available boolean not null default true,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_trending boolean not null default false,
  add column if not exists is_latest boolean not null default true,
  add column if not exists is_best_seller boolean not null default false,
  add column if not exists approval_status text not null default 'pending',
  add column if not exists rating numeric(3, 2) not null default 0,
  add column if not exists review_count integer not null default 0,
  add column if not exists views_count integer not null default 0,
  add column if not exists sales_count integer not null default 0,
  add column if not exists delivery_time_days integer default 2,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_products_category_id on public.products (category_id);
create index if not exists idx_products_seller_id on public.products (seller_id);
create index if not exists idx_products_approval_status on public.products (approval_status);

-- -----------------------------------------------------------------------------
-- 6. BANNERS
-- -----------------------------------------------------------------------------
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text not null,
  target_link text not null default '/search',
  category_slug text,
  badge text,
  background_color_hex text default '#064e3b',
  active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. COUPONS
-- -----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  min_purchase_amount numeric(12, 2),
  max_discount_amount numeric(12, 2),
  expiry_date date not null,
  is_active boolean not null default true,
  usage_count integer not null default 0,
  usage_limit integer,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 8. CART ITEMS & WISHLISTS
-- -----------------------------------------------------------------------------
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

-- -----------------------------------------------------------------------------
-- 9. ORDERS
-- -----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.profiles (id) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address jsonb not null,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  coupon_code text,
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  payment_method text not null check (payment_method in ('esewa', 'khalti', 'bank_transfer', 'cod')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'processing', 'pending_verification', 'cod_pending', 'paid', 'completed', 'failed', 'refunded')),
  payment_details jsonb default '{}'::jsonb,
  order_status text not null default 'pending' check (order_status in ('pending', 'pending_confirmation', 'confirmed', 'processing', 'shipped', 'handed_to_courier', 'out_for_delivery', 'delivered', 'cancelled', 'returned')),
  status_history jsonb not null default '[]'::jsonb,
  seller_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders
  add column if not exists order_number text,
  add column if not exists user_id uuid references public.profiles (id) on delete restrict,
  add column if not exists customer_name text not null default '',
  add column if not exists customer_email text not null default '',
  add column if not exists customer_phone text not null default '',
  add column if not exists shipping_address jsonb not null default '{}'::jsonb,
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists subtotal numeric(12, 2) not null default 0,
  add column if not exists delivery_fee numeric(12, 2) not null default 0,
  add column if not exists discount_amount numeric(12, 2) not null default 0,
  add column if not exists coupon_code text,
  add column if not exists total_amount numeric(12, 2) not null default 0,
  add column if not exists payment_method text not null default 'cod',
  add column if not exists payment_status text not null default 'pending',
  add column if not exists payment_details jsonb default '{}'::jsonb,
  add column if not exists order_status text not null default 'pending',
  add column if not exists status_history jsonb not null default '[]'::jsonb,
  add column if not exists seller_ids jsonb not null default '[]'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create index if not exists idx_orders_user_id on public.orders (user_id);

-- Seller sub-orders / order_items commission snapshot table (10% platform commission)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete restrict,
  product_id uuid references public.products (id) on delete set null,
  title text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  item_subtotal numeric(12, 2) not null check (item_subtotal >= 0),
  commission_rate numeric(5, 4) not null default 0.10 check (commission_rate >= 0 and commission_rate <= 1),
  commission_amount numeric(12, 2) not null check (commission_amount >= 0),
  seller_payout_amount numeric(12, 2) not null check (seller_payout_amount >= 0),
  shipping_status text not null default 'pending',
  courier_tracking_id text,
  payout_status text not null default 'unpaid' check (payout_status in ('unpaid', 'paid')),
  payout_method text,
  payout_reference text,
  payout_paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_order_items_seller_id on public.order_items (seller_id);
create index if not exists idx_order_items_order_id on public.order_items (order_id);
alter table public.order_items enable row level security;

drop policy if exists "Order items readable by owner, seller, or admin" on public.order_items;
create policy "Order items readable by owner, seller, or admin" on public.order_items
  for select using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())
    or exists (select 1 from public.sellers s where s.id = order_items.seller_id and s.user_id = auth.uid())
  );
drop policy if exists "Buyers insert own order items" on public.order_items;
create policy "Buyers insert own order items" on public.order_items
  for insert with check (
    exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())
    and commission_rate = 0.10
    and payout_status = 'unpaid'
  );
drop policy if exists "Sellers update own shipping or admins manage payouts" on public.order_items;
create policy "Sellers update own shipping or admins manage payouts" on public.order_items
  for update using (
    public.is_admin()
    or exists (select 1 from public.sellers s where s.id = order_items.seller_id and s.user_id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 10. REVIEWS
-- -----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_name text not null,
  user_avatar text,
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  verified_purchase boolean not null default false,
  seller_reply text,
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now()
);
alter table public.reviews
  add column if not exists product_id uuid references public.products (id) on delete cascade,
  add column if not exists user_id uuid references public.profiles (id) on delete cascade,
  add column if not exists status text not null default 'published';
create index if not exists idx_reviews_product_id on public.reviews (product_id);

-- -----------------------------------------------------------------------------
-- 11. WEBSITE SETTINGS (Singleton row id = 1)
-- -----------------------------------------------------------------------------
create table if not exists public.website_settings (
  id integer primary key check (id = 1),
  site_name text not null default 'HaatBazaar',
  support_phone text not null default '+977-9806606729',
  support_email text not null default 'support@haatbazaar.com.np',
  office_address text not null default 'Pokhara, Gandaki, Nepal',
  default_delivery_fee numeric(10, 2) not null default 100,
  free_delivery_threshold numeric(10, 2) not null default 4000,
  currency text not null default 'NPR',
  esewa_merchant_code text not null default '',
  khalti_public_key text not null default '',
  bank_account_details jsonb not null default '{}'::jsonb,
  enable_cod boolean not null default true,
  enable_esewa boolean not null default true,
  enable_khalti boolean not null default true,
  enable_bank_transfer boolean not null default true,
  announcement_text text default 'Nationwide delivery across all 7 provinces of Nepal | Secure payments with eSewa, Khalti & COD',
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- ROW LEVEL SECURITY POLICIES
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.sellers enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.banners enable row level security;
alter table public.coupons enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;
alter table public.website_settings enable row level security;

-- Profiles
drop policy if exists "Users can view own profile or admin" on public.profiles;
create policy "Users can view own profile or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists "Users can update own profile or admin" on public.profiles;
create policy "Users can update own profile or admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Addresses
drop policy if exists "Users manage own addresses" on public.addresses;
create policy "Users manage own addresses" on public.addresses
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- Sellers
drop policy if exists "Public can view approved sellers" on public.sellers;
create policy "Public can view approved sellers" on public.sellers
  for select using (status = 'approved' or user_id = auth.uid() or public.is_admin());
drop policy if exists "Authenticated users can apply as seller" on public.sellers;
create policy "Authenticated users can apply as seller" on public.sellers
  for insert with check (auth.uid() = user_id and status = 'pending');
drop policy if exists "Sellers update own store or admin" on public.sellers;
create policy "Sellers update own store or admin" on public.sellers
  for update using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = (select s.status from public.sellers s where s.id = sellers.id))
  );

-- Categories
drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories" on public.categories for select using (true);
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories
  for all using (public.is_admin()) with check (public.is_admin());

-- Products
drop policy if exists "Public can read approved products" on public.products;
create policy "Public can read approved products" on public.products
  for select using (
    approval_status = 'approved'
    or public.is_admin()
    or exists (select 1 from public.sellers s where s.id = products.seller_id and s.user_id = auth.uid())
  );
drop policy if exists "Approved sellers insert own products" on public.products;
create policy "Approved sellers insert own products" on public.products
  for insert with check (
    approval_status = 'pending'
    and exists (
      select 1 from public.sellers s
      where s.id = products.seller_id
        and s.user_id = auth.uid()
        and s.status = 'approved'
    )
  );
drop policy if exists "Sellers update own products or admin" on public.products;
create policy "Sellers update own products or admin" on public.products
  for update using (
    public.is_admin()
    or exists (select 1 from public.sellers s where s.id = products.seller_id and s.user_id = auth.uid())
  )
  with check (
    public.is_admin()
    or (
      exists (select 1 from public.sellers s where s.id = products.seller_id and s.user_id = auth.uid())
      and approval_status = (select p.approval_status from public.products p where p.id = products.id)
    )
  );
drop policy if exists "Sellers delete own products or admin" on public.products;
create policy "Sellers delete own products or admin" on public.products
  for delete using (
    public.is_admin()
    or exists (select 1 from public.sellers s where s.id = products.seller_id and s.user_id = auth.uid())
  );

-- Banners
drop policy if exists "Public can read active banners" on public.banners;
create policy "Public can read active banners" on public.banners
  for select using (active = true or public.is_admin());
drop policy if exists "Admins manage banners" on public.banners;
create policy "Admins manage banners" on public.banners
  for all using (public.is_admin()) with check (public.is_admin());

-- Coupons
drop policy if exists "Authenticated users read active coupons" on public.coupons;
create policy "Authenticated users read active coupons" on public.coupons
  for select using ((is_active = true and auth.uid() is not null) or public.is_admin());
drop policy if exists "Admins manage coupons" on public.coupons;
create policy "Admins manage coupons" on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

-- Cart items
drop policy if exists "Users manage own cart" on public.cart_items;
create policy "Users manage own cart" on public.cart_items
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Wishlists
drop policy if exists "Users manage own wishlist" on public.wishlists;
create policy "Users manage own wishlist" on public.wishlists
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Orders
drop policy if exists "Customers, involved sellers, and admins view orders" on public.orders;
create policy "Customers, involved sellers, and admins view orders" on public.orders
  for select using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.sellers s
      where s.user_id = auth.uid() and orders.seller_ids ? s.id::text
    )
  );
drop policy if exists "Customers create own pending orders" on public.orders;
create policy "Customers create own pending orders" on public.orders
  for insert with check (
    user_id = auth.uid()
    and payment_status in ('pending', 'pending_verification', 'cod_pending')
    and order_status in ('pending', 'pending_confirmation')
  );
drop policy if exists "Admins or involved sellers update order status" on public.orders;
create policy "Admins or involved sellers update order status" on public.orders
  for update using (
    public.is_admin()
    or (user_id = auth.uid() and order_status in ('pending', 'confirmed'))
    or exists (
      select 1 from public.sellers s
      where s.user_id = auth.uid() and orders.seller_ids ? s.id::text
    )
  );

-- Reviews
drop policy if exists "Public can read published reviews" on public.reviews;
create policy "Public can read published reviews" on public.reviews
  for select using (status = 'published' or user_id = auth.uid() or public.is_admin());
drop policy if exists "Authenticated users create own reviews" on public.reviews;
create policy "Authenticated users create own reviews" on public.reviews
  for insert with check (user_id = auth.uid());
drop policy if exists "Admins moderate reviews" on public.reviews;
create policy "Admins moderate reviews" on public.reviews
  for update using (public.is_admin()) with check (public.is_admin());

-- Website settings
drop policy if exists "Public can read website settings" on public.website_settings;
create policy "Public can read website settings" on public.website_settings for select using (true);
drop policy if exists "Admins update website settings" on public.website_settings;
create policy "Admins update website settings" on public.website_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 12. STORAGE BUCKET & RLS POLICIES: avatars (Profile Photos for All Roles)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Public can view avatars" on storage.objects;
create policy "Public can view avatars" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Refresh PostgREST schema cache immediately so tables are visible without PGRST205
notify pgrst, 'reload schema';
