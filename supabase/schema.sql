-- Flood Night shared operational state table for Supabase Postgres
-- Run this once in your Supabase SQL Editor, then set SUPABASE_URL and
-- SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables (server-side only).
--
-- Security Model:
-- * Row Level Security is enabled and direct anonymous/client access is REVOKED.
-- * Only the backend API (using server-side SUPABASE_SERVICE_ROLE_KEY) reads/writes state.
-- * Citizen contact details and officer logs are never exposed to public browser queries.

create table if not exists public.flood_night_state (
  id text primary key,
  state jsonb not null,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.flood_night_state enable row level security;

-- Remove permissive demo policy if an earlier version created it
drop policy if exists "Allow public demo state read/write" on public.flood_night_state;

-- Deny all direct access for anon and authenticated public roles
revoke all on table public.flood_night_state from anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'flood_night_state'
      and policyname = 'Deny direct public client access'
  ) then
    create policy "Deny direct public client access"
      on public.flood_night_state
      as restrictive
      for all
      to anon, authenticated
      using (false)
      with check (false);
  end if;
end $$;
