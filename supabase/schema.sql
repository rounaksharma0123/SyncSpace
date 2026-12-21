-- SyncSpace Complete Supabase PostgreSQL Schema & Realtime Setup
-- Run this script in Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql/new)

-- 1. Enable UUID Extension
create extension if not exists "uuid-ossp";

-- 2. Sessions Table
create table if not exists public.sessions (
  id uuid primary key default uuid_generate_v4(),
  code text not null unique,
  host_id text not null,
  host_name text not null,
  name text not null,
  is_active boolean default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_sessions_code on public.sessions (code);

-- 3. Participants Table
create table if not exists public.participants (
  session_id uuid references public.sessions(id) on delete cascade not null,
  user_id text not null,
  display_name text not null,
  is_host boolean default false,
  is_online boolean default true,
  joined_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (session_id, user_id)
);

-- 4. Playback State Table (Shared Sync Clock)
create table if not exists public.playback (
  session_id uuid primary key references public.sessions(id) on delete cascade not null,
  track jsonb,
  is_playing boolean default false,
  progress_ms integer default 0,
  updated_at bigint default (extract(epoch from now()) * 1000)::bigint not null
);

-- 5. Song Requests Table (Suggested by Guests)
create table if not exists public.song_requests (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid references public.sessions(id) on delete cascade not null,
  track jsonb not null,
  requested_by text not null,
  requested_by_id text not null,
  status text check (status in ('pending', 'approved', 'rejected')) default 'pending',
  requested_at bigint default (extract(epoch from now()) * 1000)::bigint not null
);

-- 6. Up Next Session Queue Table
create table if not exists public.session_queue (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid references public.sessions(id) on delete cascade not null,
  track jsonb not null,
  added_by text not null,
  added_at bigint default (extract(epoch from now()) * 1000)::bigint not null
);

-- 7. User Feedback & Problem Reports Table
create table if not exists public.app_feedback (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null,
  user_name text default 'Anonymous',
  category text default 'bug',
  severity text default 'medium',
  message text not null,
  device_info jsonb,
  route text,
  session_id text,
  status text default 'open',
  admin_note text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 8. Automatic Error Telemetry Table
create table if not exists public.app_errors (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null,
  error_type text default 'runtime',
  message text not null,
  stack text,
  device_info jsonb,
  route text,
  session_id text,
  resolved boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 9. Enable Row Level Security (RLS)
alter table public.sessions enable row level security;
alter table public.participants enable row level security;
alter table public.playback enable row level security;
alter table public.song_requests enable row level security;
alter table public.session_queue enable row level security;
alter table public.app_feedback enable row level security;
alter table public.app_errors enable row level security;

create policy "Allow all operations for sessions" on public.sessions for all using (true) with check (true);
create policy "Allow all operations for participants" on public.participants for all using (true) with check (true);
create policy "Allow all operations for playback" on public.playback for all using (true) with check (true);
create policy "Allow all operations for song_requests" on public.song_requests for all using (true) with check (true);
create policy "Allow all operations for session_queue" on public.session_queue for all using (true) with check (true);
create policy "Allow all feedback ops" on public.app_feedback for all using (true) with check (true);
create policy "Allow all error log ops" on public.app_errors for all using (true) with check (true);

-- 10. Enable Supabase Realtime Publication
alter publication supabase_realtime add table public.sessions;
alter publication supabase_realtime add table public.participants;
alter publication supabase_realtime add table public.playback;
alter publication supabase_realtime add table public.song_requests;
alter publication supabase_realtime add table public.session_queue;
