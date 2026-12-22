-- Me&Me live, read-only progress sharing.
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.meandme_progress_shares (
  token text primary key,
  owner_key_hash text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.meandme_progress_shares enable row level security;
revoke all on public.meandme_progress_shares from anon, authenticated, public;

-- Older versions of these functions may return a different type, which Postgres refuses to
-- replace in place. Dropping them first makes this file safe to re-run. Stored data is not affected.
drop function if exists public.publish_meandme_progress(text, text, jsonb);
drop function if exists public.get_meandme_progress(text);
drop function if exists public.revoke_meandme_progress(text, text);

create or replace function public.publish_meandme_progress(
  p_token text,
  p_owner_key text,
  p_payload jsonb
) returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  changed integer;
begin
  if p_token is null or length(p_token) < 40
     or p_owner_key is null or length(p_owner_key) < 40 then
    return false;
  end if;

  -- The anon key is public, so cap what one call can store (about 400 KB).
  if pg_column_size(coalesce(p_payload, '{}'::jsonb)) > 400000 then
    return false;
  end if;

  insert into public.meandme_progress_shares(token, owner_key_hash, payload, updated_at)
  values (
    p_token,
    encode(digest(p_owner_key, 'sha256'), 'hex'),
    coalesce(p_payload, '{}'::jsonb),
    now()
  )
  on conflict (token) do update
    set payload = excluded.payload,
        updated_at = now()
    where public.meandme_progress_shares.owner_key_hash = excluded.owner_key_hash
      and public.meandme_progress_shares.revoked_at is null;

  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

create or replace function public.get_meandme_progress(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object('payload', payload, 'updated_at', updated_at)
    into result
    from public.meandme_progress_shares
   where token = p_token
     and revoked_at is null;
  return result;
end;
$$;

create or replace function public.revoke_meandme_progress(
  p_token text,
  p_owner_key text
) returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  changed integer;
begin
  if p_token is null or p_owner_key is null then
    return false;
  end if;

  update public.meandme_progress_shares
     set revoked_at = now(), updated_at = now()
   where token = p_token
     and owner_key_hash = encode(digest(p_owner_key, 'sha256'), 'hex')
     and revoked_at is null;

  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

revoke all on function public.publish_meandme_progress(text, text, jsonb) from public;
revoke all on function public.get_meandme_progress(text) from public;
revoke all on function public.revoke_meandme_progress(text, text) from public;

grant execute on function public.publish_meandme_progress(text, text, jsonb) to anon, authenticated;
grant execute on function public.get_meandme_progress(text) to anon, authenticated;
grant execute on function public.revoke_meandme_progress(text, text) to anon, authenticated;
