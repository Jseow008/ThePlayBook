-- Read only. The review fingerprint binds the exact active items, titles, counts and values.
WITH sections AS (
    SELECT item_id, count(*) AS n, sum(regexp_count(markdown_body COLLATE "C",
        E'[^\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+')) AS words
    FROM public.segment WHERE deleted_at IS NULL GROUP BY item_id
), estimates AS (
    SELECT c.id, c.title, c.type, c.status, coalesce(s.n, 0) AS n, coalesce(s.words, 0) AS words,
           c.duration_seconds AS stored, nullif(((s.words + 199) / 200) * 60, 0)::int AS expected
    FROM public.content_item c LEFT JOIN sections s ON s.item_id = c.id
    WHERE c.deleted_at IS NULL
), changes AS (
    SELECT * FROM estimates WHERE stored IS DISTINCT FROM expected
), review AS (
    SELECT encode(sha256(convert_to(string_agg(
        concat_ws('|',id,title,type,status,n,words,coalesce(stored::text,'-'),expected), E'\n' ORDER BY id), 'UTF8')),'hex') AS review_sha256 FROM changes
)
SELECT status, type, title, n AS sections, words, stored AS old_seconds, expected AS new_seconds,
       id, review_sha256
FROM changes CROSS JOIN review
ORDER BY status::text DESC, abs(expected - stored) DESC NULLS LAST, id;
