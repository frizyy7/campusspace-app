-- ==========================================
-- CampusSpace — Skema Database PostgreSQL (Supabase)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor
-- ==========================================

-- 1. Tabel Users
create table if not exists public.users (
  user_id text primary key,
  name text not null,
  student_id text not null unique,
  password text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. Tabel Items (Inventaris)
create table if not exists public.items (
  item_id text primary key,
  item_name text not null,
  category text not null default 'Electronics',
  status text not null default 'Available' check (status in ('Available', 'Borrowed')),
  created_at timestamptz not null default now()
);

-- 3. Tabel Bookings (Peminjaman)
create table if not exists public.bookings (
  booking_id text primary key,
  user_id text not null references public.users(user_id) on delete cascade,
  item_id text not null references public.items(item_id) on delete cascade,
  borrow_date date not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved')),
  created_at timestamptz not null default now()
);

-- Index pada Foreign Key agar join & query lebih cepat
create index if not exists idx_bookings_user_id on public.bookings(user_id);
create index if not exists idx_bookings_item_id on public.bookings(item_id);

-- Aktifkan Row Level Security (RLS) agar tabel aman dari akses anon publik.
-- Backend Flask menggunakan SUPABASE_KEY (service_role key) di sisi server yang melewati RLS.
alter table public.users enable row level security;
alter table public.items enable row level security;
alter table public.bookings enable row level security;

-- Berikan hak akses ke role service_role (digunakan backend Flask)
grant usage on schema public to service_role;
grant all privileges on table public.users, public.items, public.bookings to service_role;

-- ==========================================
-- Seed Data Awal (Demo)
-- ==========================================
insert into public.users (user_id, name, student_id, password, role) values
  ('U01', 'Abyan Rahman Al Fariz', '103112430021', '123', 'student'),
  ('U02', 'Faiz Az-Zahra Winanto P.', '103112430001', '123', 'student'),
  ('U03', 'Khanif Yunan Pratama', '103112430017', '123', 'student'),
  ('U04', 'Admin Lab Informatika', '19880101', 'admin', 'admin')
on conflict (user_id) do nothing;

insert into public.items (item_id, item_name, category, status) values
  ('I01', 'Epson EB-X500 Projector', 'Electronics', 'Available'),
  ('I02', 'Discussion Room 304 - TULT', 'Room', 'Borrowed'),
  ('I03', 'Aula Rachmat Effendi', 'Room', 'Available')
on conflict (item_id) do nothing;

insert into public.bookings (booking_id, user_id, item_id, borrow_date, status) values
  ('B01', 'U01', 'I02', '2026-11-20', 'Approved')
on conflict (booking_id) do nothing;
