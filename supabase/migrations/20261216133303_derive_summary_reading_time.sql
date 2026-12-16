-- Future writes only. Existing catalogue estimates are a separately reviewed data repair.
-- This is reading time, independent of narration timings and personal reading activity.
CREATE FUNCTION private.derive_summary_reading_time() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    words bigint;
BEGIN
    -- Preserve the positive-duration CHECK and leave archived snapshots intact.
    IF NEW.duration_seconds <= 0 OR NEW.deleted_at IS NOT NULL THEN
        RETURN NEW;
    END IF;
    -- The parent is created first, including for imports and version copies.
    IF TG_OP = 'INSERT' THEN
        NEW.duration_seconds := NULL;
        RETURN NEW;
    END IF;

    -- Exact ECMAScript whitespace set used by lib/summary-reading-time.ts.
    -- Use C collation so ranges are code points regardless of database locale.
    SELECT sum(regexp_count(s.markdown_body COLLATE "C",
        E'[^\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+'))
    INTO words FROM public.segment s
    WHERE s.item_id = NEW.id AND s.deleted_at IS NULL;

    NEW.duration_seconds := nullif(((words + 199) / 200) * 60, 0);
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.derive_summary_reading_time() FROM PUBLIC, anon, authenticated, service_role;

-- Covers explicit duration overrides, bulk publication, replacement and restore.
CREATE TRIGGER derive_summary_reading_time
BEFORE INSERT OR UPDATE OF duration_seconds, status, deleted_at ON public.content_item
FOR EACH ROW EXECUTE FUNCTION private.derive_summary_reading_time();

CREATE FUNCTION private.refresh_segment_reading_time() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    affected uuid[];
BEGIN
    -- The existing annotation guard locks the parent before any reading edit.
    -- Transition tables let us count each affected summary only once per statement.
    IF TG_OP = 'INSERT' THEN
        SELECT array_agg(DISTINCT item_id) INTO affected FROM new_sections WHERE deleted_at IS NULL;
    ELSIF TG_OP = 'DELETE' THEN
        SELECT array_agg(DISTINCT item_id) INTO affected FROM old_sections WHERE deleted_at IS NULL;
    ELSE
        -- Timing, heading and ordering alone do not change reading time.
        SELECT array_agg(DISTINCT parent.item_id) INTO affected
        FROM old_sections o FULL JOIN new_sections n USING (id)
        CROSS JOIN LATERAL (VALUES (o.item_id), (n.item_id)) parent(item_id)
        WHERE (o.deleted_at IS NULL OR n.deleted_at IS NULL)
          AND (o.item_id, o.markdown_body, o.deleted_at)
              IS DISTINCT FROM (n.item_id, n.markdown_body, n.deleted_at);
    END IF;

    IF affected IS NOT NULL THEN
        -- Invoke the same BEFORE trigger against the final set of live sections.
        UPDATE public.content_item SET duration_seconds = NULL
        WHERE id = ANY(affected) AND deleted_at IS NULL;
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.refresh_segment_reading_time() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER refresh_reading_time_after_insert AFTER INSERT ON public.segment
REFERENCING NEW TABLE AS new_sections
FOR EACH STATEMENT EXECUTE FUNCTION private.refresh_segment_reading_time();
CREATE TRIGGER refresh_reading_time_after_update AFTER UPDATE ON public.segment
REFERENCING OLD TABLE AS old_sections NEW TABLE AS new_sections
FOR EACH STATEMENT EXECUTE FUNCTION private.refresh_segment_reading_time();
CREATE TRIGGER refresh_reading_time_after_delete AFTER DELETE ON public.segment
REFERENCING OLD TABLE AS old_sections
FOR EACH STATEMENT EXECUTE FUNCTION private.refresh_segment_reading_time();

-- Keep the existing import RPC signature, JWT guard and service-role-only ACL.
-- Batch section inserts so the statement triggers count all words once per import.
CREATE OR REPLACE FUNCTION public.insert_generated_content(
    p_title text, p_type public.content_type, p_author text DEFAULT NULL,
    p_category text DEFAULT NULL, p_status public.content_status DEFAULT 'draft',
    p_quick_mode_json jsonb DEFAULT '{}'::jsonb, p_segments jsonb DEFAULT '[]'::jsonb,
    p_isbn text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_content_id uuid;
BEGIN
    IF coalesce(auth.jwt() ->> 'role', '') <> 'service_role' THEN
        RAISE EXCEPTION 'insert_generated_content requires service role';
    END IF;
    INSERT INTO public.content_item(title, type, author, isbn, category, status, quick_mode_json)
    VALUES (p_title, p_type, p_author, p_isbn, p_category, p_status, p_quick_mode_json)
    RETURNING id INTO v_content_id;

    INSERT INTO public.segment(item_id, order_index, title, markdown_body)
    SELECT v_content_id, (s.ordinality - 1)::integer, s.value->>'title', s.value->>'content'
    FROM jsonb_array_elements(p_segments) WITH ORDINALITY AS s(value, ordinality);
    RETURN v_content_id;
END;
$$;
REVOKE ALL ON FUNCTION public.insert_generated_content(text, public.content_type, text, text,
    public.content_status, jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_generated_content(text, public.content_type, text, text,
    public.content_status, jsonb, jsonb, text) TO service_role;
