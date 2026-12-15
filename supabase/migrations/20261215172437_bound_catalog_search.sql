-- Scope the budget to the fixed catalog RPC. PostgREST must hoist
-- statement_timeout before the calling statement begins. A direct SQL
-- caller needs its own transaction-level timeout before invoking the RPC.
ALTER FUNCTION public.search_catalog_scoped(
    text, boolean, text[], public.content_type, numeric, uuid, numeric, uuid, integer
) SET statement_timeout = '3s';

NOTIFY pgrst, 'reload schema';
