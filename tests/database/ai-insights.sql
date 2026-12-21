-- Run with ON_ERROR_STOP on a disposable migrated database as the test administrator.
-- All fixtures and changes are rolled back.
begin;
do $$
declare
    owner_id uuid := gen_random_uuid();
    second_id uuid := gen_random_uuid();
    login uuid := gen_random_uuid();
    second_login uuid := gen_random_uuid();
    saved uuid;
begin
    insert into auth.users(id) values(owner_id), (second_id);
    insert into auth.sessions(id,user_id) values(login,owner_id), (second_login,second_id);
    if has_table_privilege('anon', 'public.user_ai_insights', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege('anon', 'public.user_ai_insights', 'SELECT,INSERT,UPDATE,REFERENCES') then
        raise exception 'Unexpected anonymous access to saved replies';
    end if;
    if has_table_privilege('authenticated', 'public.user_ai_insights', 'INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER')
       or exists (
           select from pg_attribute where attrelid='public.user_ai_insights'::regclass and attnum>0 and not attisdropped
           and (has_column_privilege('authenticated',attrelid,attnum,'UPDATE') <> (attname = 'personal_note')
                or has_column_privilege('authenticated',attrelid,attnum,'INSERT') <>
                   (attname in ('user_id','reply_key','content_item_id','source','question','answer','citations')))
       ) then
        raise exception 'Unexpected write grants on saved replies';
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub',owner_id,'session_id',login,'role','authenticated')::text,true);
    set local role authenticated;
    insert into public.user_ai_insights(user_id,reply_key,source,question,answer)
        values (owner_id,'one','{"kind":"library"}','How?','Plan ahead.') returning id into saved;
    begin
        insert into public.user_ai_insights(user_id,reply_key,source,question,answer)
            values(owner_id,'one','{"kind":"library"}','How?','Plan ahead.');
        raise exception 'Duplicate reply accepted';
    exception when unique_violation then null;
    end;
    begin
        update public.user_ai_insights set answer='Overwrite' where id=saved;
        raise exception 'Saved answer changed';
    exception when insufficient_privilege then null;
    end;
    update public.user_ai_insights set personal_note='Tomorrow' where id=saved and version=1;
    if not exists(select from public.user_ai_insights where id=saved and version=2 and search_text like '%Tomorrow%') then
        raise exception 'Search or version missing after editing';
    end if;
    delete from public.user_ai_insights where id=saved and version=1;
    if found then raise exception 'Stale Undo removed an edited insight'; end if;
    perform set_config('request.jwt.claims', json_build_object('sub',second_id,'session_id',second_login,'role','authenticated')::text,true);
    if exists(select from public.user_ai_insights where id=saved) then raise exception 'Owner isolation failed'; end if;
    delete from public.user_ai_insights where id=saved;
    if found then raise exception 'Another user deleted the reply'; end if;
    reset role;
    perform set_config('request.jwt.claims', '{}', true);
    delete from auth.sessions where id=login;
    perform set_config('request.jwt.claims', json_build_object('sub',owner_id,'session_id',login,'role','authenticated')::text,true);
    set local role authenticated;
    if exists(select from public.user_ai_insights where id=saved) then raise exception 'Revoked session could read'; end if;
    reset role;
    -- RESET ROLE leaves request claims intact. Account deletion runs as the
    -- administrator without a reader identity, including in cascade triggers.
    perform set_config('request.jwt.claims', '{}', true);
    if auth.uid() is not null then raise exception 'Reader identity leaked into cleanup'; end if;
    if not exists(select from public.user_ai_insights where id=saved) then raise exception 'Expected saved reply'; end if;
    delete from auth.users where id=owner_id;
    if exists(select from public.user_ai_insights where id=saved) then raise exception 'Missing account deletion cascade'; end if;
end;
$$;
rollback;
