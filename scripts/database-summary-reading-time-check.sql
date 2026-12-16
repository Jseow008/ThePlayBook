-- Disposable PostgreSQL only. Exercise the migration with the regular write paths.
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL request.jwt.claims = '{"role":"service_role"}';
SET LOCAL ROLE service_role;
DO $test$
DECLARE
    a uuid;
    b uuid := gen_random_uuid();
    revision uuid;
BEGIN
    a := public.insert_generated_content(
        p_title => 'Reading time import test', p_type => 'article',
        p_segments => jsonb_build_array(
            jsonb_build_object('title', 'First section', 'content', repeat('word ',196)),
            jsonb_build_object('title', 'Second section', 'content', E'a\u00A0b\u2028c\uFEFFd')
        ));
    IF (SELECT array_agg(title ORDER BY order_index) FROM public.segment WHERE item_id=a)
        IS DISTINCT FROM ARRAY['First section', 'Second section']
        OR (SELECT min(order_index) FROM public.segment WHERE item_id=a) IS DISTINCT FROM 0
    THEN RAISE EXCEPTION 'Import did not preserve zero-based section order'; END IF;
    INSERT INTO public.content_item(id, type, title, status, duration_seconds)
    VALUES (b, 'article', 'Reading time test', 'draft', 900);
    IF (SELECT duration_seconds FROM public.content_item WHERE id=a) IS DISTINCT FROM 60
       OR (SELECT duration_seconds FROM public.content_item WHERE id=b) IS NOT NULL
    THEN RAISE EXCEPTION 'Import, empty draft or whitespace rule failed'; END IF;

    INSERT INTO public.segment(item_id,order_index,markdown_body)
    VALUES (a,2,'word'),(b,0,repeat('word ',401));
    UPDATE public.content_item SET status='verified', duration_seconds=900 WHERE id IN (a,b);
    IF (SELECT duration_seconds FROM public.content_item WHERE id=a) IS DISTINCT FROM 120
       OR (SELECT duration_seconds FROM public.content_item WHERE id=b) IS DISTINCT FROM 180
    THEN RAISE EXCEPTION 'Bulk insert, publication or override guard failed'; END IF;

    SELECT reading_revision INTO revision FROM public.content_item WHERE id=a;
    UPDATE public.segment SET start_time_sec=0,end_time_sec=15 WHERE item_id=a AND order_index=0;
    UPDATE public.content_item SET duration_seconds=NULL WHERE id=a;
    IF NOT EXISTS (SELECT FROM public.content_item WHERE id=a AND duration_seconds=120
                   AND reading_revision IS NOT DISTINCT FROM revision)
    THEN RAISE EXCEPTION 'Timing-only edits or metadata repair changed the reading revision'; END IF;

    UPDATE public.segment SET deleted_at=now() WHERE item_id=a AND order_index=2;
    IF (SELECT duration_seconds FROM public.content_item WHERE id=a) IS DISTINCT FROM 60
    THEN RAISE EXCEPTION 'Soft delete failed'; END IF;
    UPDATE public.segment SET deleted_at=NULL WHERE item_id=a AND order_index=2;
    IF (SELECT duration_seconds FROM public.content_item WHERE id=a) IS DISTINCT FROM 120
    THEN RAISE EXCEPTION 'Section restore failed'; END IF;
    UPDATE public.segment SET markdown_body=repeat('word ',200) WHERE item_id=b;
    UPDATE public.segment SET item_id=b WHERE item_id=a AND order_index=2;
    IF (SELECT duration_seconds FROM public.content_item WHERE id=a) IS DISTINCT FROM 60
       OR (SELECT duration_seconds FROM public.content_item WHERE id=b) IS DISTINCT FROM 120
    THEN RAISE EXCEPTION 'Edit or move between summaries failed'; END IF;
    DELETE FROM public.segment WHERE item_id=b;
    IF (SELECT duration_seconds FROM public.content_item WHERE id=b) IS NOT NULL
    THEN RAISE EXCEPTION 'Deleting last section left a stale estimate'; END IF;
    -- Reproduce the legacy editor/client regression through the real graph RPC.
    PERFORM public.admin_save_content_revision(b, '{"duration_seconds":180}'::jsonb,
        jsonb_build_array(jsonb_build_object('order_index',0,'markdown_body',repeat('old ',600))));
    IF (SELECT duration_seconds FROM public.content_item WHERE id=b) IS DISTINCT FROM 180
    THEN RAISE EXCEPTION 'Three-minute starting estimate failed'; END IF;
    PERFORM public.admin_save_content_revision(b, '{"title":"Revised reading time test"}'::jsonb,
        jsonb_build_array(jsonb_build_object('order_index',0,'markdown_body',repeat('word ',1059))));
    IF (SELECT duration_seconds FROM public.content_item WHERE id=b) IS DISTINCT FROM 360
    THEN RAISE EXCEPTION 'Saved new body without refreshing duration'; END IF;

    BEGIN
        UPDATE public.content_item SET duration_seconds=-1 WHERE id=a;
        RAISE EXCEPTION 'Nonpositive duration constraint lost';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$test$;
ROLLBACK;
