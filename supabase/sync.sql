-- Me&Me end-to-end-encrypted sync.
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
--
-- Threat model:
--  * The server only ever stores ciphertext (blob). It never sees the secret, the key or any plaintext.
--  * id and auth are independent values derived client-side from a secret the server never sees.
--    id locates the vault; auth proves ownership. Knowing one does not reveal the other, and the
--    server keeps only sha256(auth), so a database leak does not reveal a usable auth value.
--  * The anon key is public, so the table is locked down (RLS on, no policies, no grants) and every
--    function re-checks authorization itself.
--  * Only built-in Postgres functions are used (sha256), no extensions required.

create table if not exists public.meandme_sync_vaults (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  auth_hash text not null check (auth_hash ~ '^[0-9a-f]{64}$'),
  blob text not null,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.meandme_sync_vaults enable row level security;
revoke all on public.meandme_sync_vaults from anon, authenticated, public;

-- Dropping first makes this file safe to re-run even if an older version had a different return type
-- (Postgres refuses to replace those in place, error 42P13). Stored data is not affected.
drop function if exists public.meandme_sync_pull(text);
drop function if exists public.meandme_sync_push(text, text, bigint, text);
drop function if exists public.meandme_sync_delete(text, text);

-- Read a vault's ciphertext. Possession of the id is the read capability (the data is encrypted).
create function public.meandme_sync_pull(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.meandme_sync_vaults%rowtype;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('found', false);
  end if;

  select * into v from public.meandme_sync_vaults where id = p_id;
  if not found then
    return jsonb_build_object('found', false);
  end if;

  return jsonb_build_object(
    'found', true,
    'rev', v.rev,
    'blob', v.blob,
    'updated_at', v.updated_at
  );
end;
$$;

-- Write with optimistic concurrency: p_base_rev must equal the current rev (0 = create).
create function public.meandme_sync_push(
  p_id text,
  p_auth text,
  p_base_rev bigint,
  p_blob text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.meandme_sync_vaults%rowtype;
  h text;
  changed integer;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$'
     or p_auth is null or length(p_auth) < 32
     or p_blob is null or length(p_blob) = 0 or length(p_blob) > 1500000
     or p_base_rev is null or p_base_rev < 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  h := encode(sha256(convert_to(p_auth, 'utf8')), 'hex');

  -- Create path. If two callers race, only one insert wins; the loser falls through below.
  if p_base_rev = 0 then
    insert into public.meandme_sync_vaults(id, auth_hash, blob, rev, updated_at)
    values (p_id, h, p_blob, 1, now())
    on conflict (id) do nothing;

    get diagnostics changed = row_count;
    if changed = 1 then
      return jsonb_build_object('ok', true, 'rev', 1);
    end if;
  end if;

  select * into v from public.meandme_sync_vaults where id = p_id for update;

  if not found then
    -- Nothing to update (never existed, or deleted meanwhile).
    return jsonb_build_object('ok', false, 'error', 'conflict', 'rev', 0);
  end if;

  if h <> v.auth_hash then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  if v.rev <> p_base_rev then
    return jsonb_build_object('ok', false, 'error', 'conflict', 'rev', v.rev, 'blob', v.blob);
  end if;

  update public.meandme_sync_vaults
     set blob = p_blob, rev = v.rev + 1, updated_at = now()
   where id = p_id
  returning rev into v.rev;

  return jsonb_build_object('ok', true, 'rev', v.rev);
end;
$$;

-- Delete a vault; requires the matching auth value.
create function public.meandme_sync_delete(p_id text, p_auth text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_auth is null or length(p_auth) < 32 then
    return jsonb_build_object('ok', false);
  end if;

  delete from public.meandme_sync_vaults
   where id = p_id
     and auth_hash = encode(sha256(convert_to(p_auth, 'utf8')), 'hex');

  get diagnostics changed = row_count;
  return jsonb_build_object('ok', changed = 1);
end;
$$;

revoke all on function public.meandme_sync_pull(text) from public;
revoke all on function public.meandme_sync_push(text, text, bigint, text) from public;
revoke all on function public.meandme_sync_delete(text, text) from public;

grant execute on function public.meandme_sync_pull(text) to anon, authenticated;
grant execute on function public.meandme_sync_push(text, text, bigint, text) to anon, authenticated;
grant execute on function public.meandme_sync_delete(text, text) to anon, authenticated;
