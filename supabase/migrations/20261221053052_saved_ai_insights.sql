-- AI replies and their annotations never enter the personal evidence index.
-- Keep a snapshot even if the original source is later withdrawn.
create table public.user_ai_insights (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    reply_key text not null check (char_length(reply_key) between 1 and 320),
    content_item_id uuid,
    source jsonb not null check (jsonb_typeof(source) = 'object'
        and source ? 'kind' and source->>'kind' in ('passage','author','library','notes')
        and octet_length(source::text) <= 80000),
    question text not null check (char_length(btrim(question)) between 1 and 20000),
    answer text not null check (char_length(btrim(answer)) between 1 and 40000),
    citations jsonb not null default '[]' check (jsonb_typeof(citations) = 'array'
        and jsonb_array_length(citations) <= 8 and octet_length(citations::text) <= 210000),
    version integer not null default 1,
    personal_note text not null default '' check (char_length(personal_note) <= 2000),
    search_text text generated always as (
        question || ' ' || answer || ' ' || personal_note || ' ' ||
        coalesce(source->>'title','') || ' ' || coalesce(source->>'author','') || ' ' ||
        coalesce(source->'passage'->>'text','') || ' ' || coalesce(source->>'section','')
    ) stored,
    created_at timestamptz not null default now(),
    unique(user_id, reply_key)
);
create index user_ai_insights_recent on public.user_ai_insights(user_id, created_at desc, id desc);
create index user_ai_insights_source on public.user_ai_insights(user_id, content_item_id, created_at desc, id desc);

-- Check revocation for direct PostgREST access too. Run once per statement.
create function private.active_insight_owner() returns uuid
language sql stable security definer set search_path = '' as $$
    select s.user_id from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id','')::uuid
      and s.user_id = auth.uid() and (s.not_after is null or s.not_after > now())
$$;
revoke all on function private.active_insight_owner() from public, anon;
grant execute on function private.active_insight_owner() to authenticated;
alter table public.user_ai_insights enable row level security;
revoke all on public.user_ai_insights from public, anon, authenticated;
grant select, delete, insert (user_id,reply_key,content_item_id,source,question,answer,citations),
    update (personal_note) on public.user_ai_insights to authenticated;
create policy "Only current owner manages saved replies" on public.user_ai_insights for all to authenticated
    using (user_id = (select private.active_insight_owner()))
    with check (user_id = (select private.active_insight_owner()));

-- Optimistic locking for edits, deletes and Undo. Readers cannot set the version.
create function private.bump_insight_version() returns trigger language plpgsql
set search_path = '' as $$
begin
    new.version := old.version + 1;
    return new;
end;
$$;
revoke all on function private.bump_insight_version() from public, anon, authenticated;
create trigger bump_insight_version before update on public.user_ai_insights
    for each row execute function private.bump_insight_version();

-- Serialize admission for a single account, without using its highlight or reflection allowance.
create function private.guard_insight_insert() returns trigger language plpgsql security definer
set search_path = '' set lock_timeout = '3s' as $$
begin
    if new.user_id is distinct from auth.uid() then
        raise exception 'Owner mismatch' using errcode='42501';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('insights:'||new.user_id::text, 0));
    if exists(select 1 from public.user_ai_insights where user_id=new.user_id
        and created_at > now() - interval '1 minute' offset 29) then
        raise exception 'Too many saves' using errcode='PT429';
    end if;
    return new;
end;
$$;
revoke all on function private.guard_insight_insert() from public, anon, authenticated;
create trigger guard_insight_insert before insert on public.user_ai_insights
    for each row execute function private.guard_insight_insert();
