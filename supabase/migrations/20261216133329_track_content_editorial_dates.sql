-- Existing updated_at includes maintenance writes and remains the optimistic
-- concurrency token. No UPDATE or volatile default on historical rows.
ALTER TABLE public.content_item ADD COLUMN content_updated_at timestamptz;
COMMENT ON COLUMN public.content_item.content_updated_at IS
    'Last change to Key Takeaways or active Deep Mode sections. NULL when no editorial date is known.';

CREATE FUNCTION private.track_content_editorial_date() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    -- Ignore the editor's blank placeholder rows just as the public preview does.
    whitespace constant text := E'\u0009\u000A\u000B\u000C\u000D\u0020\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF';
    before_list text[];
    after_list text[];
BEGIN
    IF TG_OP = 'INSERT' OR NEW.quick_mode_json->'key_takeaways'
        IS DISTINCT FROM OLD.quick_mode_json->'key_takeaways' THEN
        SELECT array_agg(value ORDER BY ordinality) INTO after_list
        FROM jsonb_array_elements_text(NEW.quick_mode_json->'key_takeaways') WITH ORDINALITY
        WHERE btrim(value, whitespace) <> '';
        IF TG_OP = 'UPDATE' THEN
            SELECT array_agg(value ORDER BY ordinality) INTO before_list
            FROM jsonb_array_elements_text(OLD.quick_mode_json->'key_takeaways') WITH ORDINALITY
            WHERE btrim(value, whitespace) <> '';
        END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
        NEW.content_updated_at := CASE WHEN NEW.deleted_at IS NULL AND after_list IS NOT NULL
            THEN statement_timestamp() END;
    ELSIF NEW.deleted_at IS NULL AND after_list IS DISTINCT FROM before_list THEN
        NEW.content_updated_at := greatest(OLD.content_updated_at, statement_timestamp());
    ELSIF NOT (pg_trigger_depth() > 1 AND NEW.deleted_at IS NULL
               AND NEW.content_updated_at IS NOT DISTINCT FROM statement_timestamp()) THEN
        -- Ignore caller-supplied dates. Only a nested section trigger stamps the parent.
        NEW.content_updated_at := OLD.content_updated_at;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.track_content_editorial_date() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER track_content_editorial_date
BEFORE INSERT OR UPDATE OF quick_mode_json, content_updated_at ON public.content_item
FOR EACH ROW EXECUTE FUNCTION private.track_content_editorial_date();

-- Use actual changes after conflict handling. The existing annotation guard
-- serializes edits on the parent. Touch each parent at most once per statement.
CREATE FUNCTION private.track_section_editorial_date() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    affected uuid[];
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT array_agg(DISTINCT item_id) INTO affected FROM added WHERE deleted_at IS NULL;
    ELSIF TG_OP = 'DELETE' THEN
        SELECT array_agg(DISTINCT item_id) INTO affected FROM removed WHERE deleted_at IS NULL;
    ELSE
        SELECT array_agg(DISTINCT parent.id) INTO affected
        FROM removed o FULL JOIN added n USING (id)
        CROSS JOIN LATERAL (VALUES
            (CASE WHEN o.deleted_at IS NULL THEN o.item_id END),
            (CASE WHEN n.deleted_at IS NULL THEN n.item_id END)
        ) AS parent(id)
        WHERE parent.id IS NOT NULL AND
            (o.item_id, o.order_index, coalesce(o.title,''), o.markdown_body, o.deleted_at IS NULL)
            IS DISTINCT FROM
            (n.item_id, n.order_index, coalesce(n.title,''), n.markdown_body, n.deleted_at IS NULL);
    END IF;

    IF affected IS NOT NULL THEN
        UPDATE public.content_item SET content_updated_at = statement_timestamp()
        WHERE id = ANY(affected) AND deleted_at IS NULL
          AND (content_updated_at IS NULL OR content_updated_at < statement_timestamp());
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.track_section_editorial_date() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER track_editorial_section_insert AFTER INSERT ON public.segment
REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION private.track_section_editorial_date();
CREATE TRIGGER track_editorial_section_update AFTER UPDATE ON public.segment
REFERENCING OLD TABLE AS removed NEW TABLE AS added
FOR EACH STATEMENT EXECUTE FUNCTION private.track_section_editorial_date();
CREATE TRIGGER track_editorial_section_delete AFTER DELETE ON public.segment
REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.track_section_editorial_date();

-- Append the new column in place to retain dependencies, grants and invoker RLS.
CREATE OR REPLACE VIEW public.admin_content_workbench_readiness WITH (security_invoker = true) AS
WITH segment_counts AS (
    SELECT
        s.item_id AS content_item_id,
        COUNT(*)::integer AS total_segments
    FROM public.segment s
    WHERE s.deleted_at IS NULL
      AND btrim(COALESCE(s.markdown_body, '')) <> ''
    GROUP BY s.item_id
),
embedded_segment_counts AS (
    SELECT
        s.item_id AS content_item_id,
        COUNT(DISTINCT seg.segment_id)::integer AS embedded_segments
    FROM public.segment s
    INNER JOIN public.segment_embedding_gemini seg
      ON seg.segment_id = s.id
     AND seg.content_item_id = s.item_id
    WHERE s.deleted_at IS NULL
      AND btrim(COALESCE(s.markdown_body, '')) <> ''
    GROUP BY s.item_id
)
SELECT
    ci.id,
    ci.title,
    ci.type,
    ci.author,
    ci.category,
    ci.status,
    ci.is_featured,
    ci.audio_url,
    ci.narration_status,
    ci.narration_error,
    ci.narration_requested_at,
    ci.narration_started_at,
    ci.narration_completed_at,
    ci.created_at,
    ci.updated_at,
    ci.deleted_at,
    ci.embedding,
    (ci.embedding IS NOT NULL) AS has_content_embedding,
    COALESCE(sc.total_segments, 0)::integer AS total_segments,
    LEAST(
        COALESCE(esc.embedded_segments, 0),
        COALESCE(sc.total_segments, 0)
    )::integer AS embedded_segments,
    GREATEST(
        COALESCE(sc.total_segments, 0) - COALESCE(esc.embedded_segments, 0),
        0
    )::integer AS missing_segments,
    CASE
        WHEN ci.status <> 'verified' THEN 'not_applicable'
        WHEN ci.embedding IS NULL THEN 'stale'
        WHEN COALESCE(sc.total_segments, 0) = 0 THEN 'stale'
        WHEN COALESCE(esc.embedded_segments, 0) < COALESCE(sc.total_segments, 0) THEN 'stale'
        ELSE 'ready'
    END AS ai_status,
    ci.content_updated_at
FROM public.content_item ci
LEFT JOIN segment_counts sc
  ON sc.content_item_id = ci.id
LEFT JOIN embedded_segment_counts esc
  ON esc.content_item_id = ci.id;
