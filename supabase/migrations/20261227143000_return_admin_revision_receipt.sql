-- Return the exact revision written under the existing transaction lock.
-- A subsequent SELECT from the application could pick up another editor's save.
-- Preserve the RPC signature, grants, scoped lock, and linked-draft handling.
CREATE OR REPLACE FUNCTION public.admin_save_content_revision(
    p_content_id uuid, p_content_patch jsonb DEFAULT '{}'::jsonb,
    p_segments jsonb DEFAULT NULL, p_artifacts jsonb DEFAULT NULL,
    p_source_updated_at timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE source public.content_item%ROWTYPE; target_id uuid; existing_draft uuid; mapped_segments jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('content-revision:' || p_content_id::text, 0));
    SELECT * INTO source FROM public.content_item WHERE id=p_content_id FOR UPDATE;
    IF NOT FOUND OR source.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Summary not found' USING ERRCODE='P0002'; END IF;
    IF p_source_updated_at IS NOT NULL AND source.updated_at IS DISTINCT FROM p_source_updated_at THEN
        RAISE EXCEPTION 'Summary changed; reload and review before saving' USING ERRCODE='40001';
    END IF;
    BEGIN
        PERFORM public.admin_update_content_graph(p_content_id,p_content_patch,p_segments,p_artifacts);
        -- Audio-only updates must invalidate old timings under the same row lock.
        IF p_segments IS NULL AND p_content_patch ? 'audio_url'
           AND (p_content_patch->>'audio_url') IS DISTINCT FROM source.audio_url THEN
            UPDATE public.segment SET start_time_sec=NULL, end_time_sec=NULL
            WHERE item_id=p_content_id AND (start_time_sec IS NOT NULL OR end_time_sec IS NOT NULL);
        END IF;
        RETURN (SELECT jsonb_build_object('content_id',id,'created_version',false,
                'status',status,'updated_at',updated_at)
            FROM public.content_item WHERE id=p_content_id);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        -- Only annotation protection routes to a linked draft. Other failures
        -- (including publication safeguards) must propagate without side effects.
        DECLARE reason text; BEGIN
            GET STACKED DIAGNOSTICS reason=PG_EXCEPTION_HINT;
            IF reason IS DISTINCT FROM 'CONTENT_VERSION_REQUIRED' THEN RAISE; END IF;
        END;
    END;
    SELECT id INTO existing_draft FROM public.content_item WHERE update_source_id=source.id AND status='draft' AND deleted_at IS NULL;
    IF existing_draft IS NOT NULL THEN
        RAISE EXCEPTION 'An updated draft already exists. Open it and review its changes before saving.'
            USING ERRCODE='40001', HINT=existing_draft::text;
    END IF;
    target_id:=public.admin_create_content_version(source.id,source.updated_at);
    IF p_segments IS NOT NULL THEN
        -- Incoming IDs belong to the original. Map retained IDs to cloned IDs
        -- using their original ordinal; incoming reorder positions stay intact.
        IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_segments) e WHERE e->>'id' IS NOT NULL
            AND NOT EXISTS(SELECT 1 FROM public.segment WHERE id=(e->>'id')::uuid AND item_id=source.id)) THEN
            RAISE EXCEPTION 'Section does not belong to the original' USING ERRCODE='22023';
        END IF;
        SELECT coalesce(jsonb_agg(e.value || jsonb_build_object('id',copy.id,'start_time_sec',NULL,'end_time_sec',NULL) ORDER BY e.ordinality),'[]')
        INTO mapped_segments FROM jsonb_array_elements(p_segments) WITH ORDINALITY e(value,ordinality)
        LEFT JOIN public.segment original ON original.id=(e.value->>'id')::uuid AND original.item_id=source.id
        LEFT JOIN public.segment copy ON copy.item_id=target_id AND copy.order_index=original.order_index;
    END IF;
    p_content_patch:=(p_content_patch - ARRAY['series_id','series_order','audio_url','narration_status','narration_error','narration_requested_at','narration_started_at','narration_completed_at']) || jsonb_build_object('status','draft');
    PERFORM public.admin_update_content_graph(target_id,p_content_patch,mapped_segments,p_artifacts);
    RETURN (SELECT jsonb_build_object('content_id',id,'created_version',true,
            'status',status,'updated_at',updated_at)
        FROM public.content_item WHERE id=target_id);
EXCEPTION WHEN lock_not_available THEN
    RAISE EXCEPTION 'Another revision is in progress; reload and try again' USING ERRCODE = '40001';
END;
$$;
