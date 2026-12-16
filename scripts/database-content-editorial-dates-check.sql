-- Disposable database only. Submit each statement separately (e.g. psql -v ON_ERROR_STOP=1 -f).
-- Separate statements are important because one editorial save has one timestamp.
BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL request.jwt.claims = '{"role":"service_role"}';
SET LOCAL request.jwt.claim.role = 'service_role';
SET LOCAL ROLE service_role;
CREATE TEMP TABLE ed_fixture (name text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), stamp timestamptz);
INSERT INTO ed_fixture(name) VALUES ('A'),('B');
CREATE FUNCTION pg_temp.assert_date(target text, changed boolean, operation text)
RETURNS void LANGUAGE plpgsql AS $check$
DECLARE
    previous timestamptz;
    current_stamp timestamptz;
BEGIN
    SELECT f.stamp, i.content_updated_at INTO STRICT previous, current_stamp
    FROM ed_fixture f JOIN public.content_item i ON i.id=f.id WHERE f.name=target;
    IF (changed AND (current_stamp IS NULL OR current_stamp <= coalesce(previous,'-infinity'::timestamptz)))
        OR (NOT changed AND current_stamp IS DISTINCT FROM previous) THEN
        RAISE EXCEPTION 'Unexpected % editorial date for %: % -> %', operation, target, previous, current_stamp;
    END IF;
    UPDATE ed_fixture SET stamp=current_stamp WHERE name=target;
END;
$check$;

INSERT INTO public.content_item(id,title,type,status,content_updated_at,quick_mode_json)
SELECT id,'Editorial fixture '||id,'article','draft','2000-01-01',
       '{"hook":"","big_idea":"","key_takeaways":["","",""]}'::jsonb FROM ed_fixture;
SELECT pg_temp.assert_date('A',false,'empty draft');
UPDATE public.content_item SET quick_mode_json='{"hook":"Hook","big_idea":"Idea","key_takeaways":[]}',
    title='Changed title', category='Business', is_featured=true, duration_seconds=360,
    cover_image_url='https://example.invalid/cover', audio_url='https://example.invalid/audio',
    content_updated_at='2020-01-01' WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',false,'metadata and empty takeaways');
UPDATE public.content_item SET quick_mode_json='{"hook":"Hook","big_idea":"Idea","key_takeaways":["One","Two"]}'
WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'add takeaways');
UPDATE public.content_item SET quick_mode_json='{"key_takeaways":["One","Two"],"hook":"New hook","big_idea":"New idea"}'
WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',false,'same takeaways');
UPDATE public.content_item SET quick_mode_json='{"hook":"New hook","big_idea":"New idea","key_takeaways":["One","\t\u00a0","Two",""]}'
WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',false,'blank takeaway rows');
UPDATE public.content_item SET quick_mode_json='{"hook":"New hook","big_idea":"New idea","key_takeaways":["Two","One"]}'
WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'reorder takeaways');
UPDATE public.content_item SET quick_mode_json=NULL WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'remove takeaways');

INSERT INTO public.segment(item_id,order_index,title,markdown_body)
SELECT id,0,'First','Body' FROM ed_fixture;
SELECT pg_temp.assert_date('A',true,'bulk insert'), pg_temp.assert_date('B',true,'bulk insert');
UPDATE public.segment SET start_time_sec=0,end_time_sec=20,markdown_body=markdown_body
WHERE item_id IN (SELECT id FROM ed_fixture);
SELECT pg_temp.assert_date('A',false,'timings'), pg_temp.assert_date('B',false,'timings');
SELECT public.admin_save_content_revision(f.id,'{"author":"Metadata"}'::jsonb,
    jsonb_build_array(jsonb_build_object('id',s.id,'order_index',s.order_index,'title',s.title,
    'markdown_body',s.markdown_body,'start_time_sec',0,'end_time_sec',30)))
FROM ed_fixture f JOIN public.segment s ON s.item_id=f.id WHERE f.name='A';
SELECT pg_temp.assert_date('A',false,'identical text through editor RPC');
UPDATE public.segment SET title='Heading' WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'heading');
UPDATE public.segment SET markdown_body='New body' WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'body');
UPDATE public.segment SET order_index=2 WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'reorder');
UPDATE public.segment SET deleted_at=now() WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'soft deletion');
UPDATE public.segment SET markdown_body='Hidden edit' WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',false,'hidden edit');
UPDATE public.segment SET deleted_at=NULL WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'restore');
UPDATE public.segment SET item_id=(SELECT id FROM ed_fixture WHERE name='B')
WHERE item_id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',true,'move out'), pg_temp.assert_date('B',true,'move in');
DELETE FROM public.segment WHERE item_id=(SELECT id FROM ed_fixture WHERE name='B');
SELECT pg_temp.assert_date('B',true,'hard deletion');
UPDATE public.content_item SET deleted_at=now() WHERE id=(SELECT id FROM ed_fixture WHERE name='A');
SELECT pg_temp.assert_date('A',false,'archive');
ROLLBACK;
