import { beginHighlightWrite, checkHighlightLimit, HighlightWaitError } from "@/lib/highlight-requests";
import { useAuthSessionIdentity } from "@/hooks/useAuthUser";
import { useQuery, useMutation, useQueryClient, useInfiniteQuery, type QueryFilters } from "@tanstack/react-query";
import type { UserHighlight } from "@/types/database";
import type { HighlightRangeRelationship } from "@/lib/highlight-ranges";

// Type for the API response which includes joined content item data
export type HighlightWithContent = UserHighlight & {
    // Replacement source metadata keeps the original identity, not its successor.
    source_replaced?: boolean;
    content_item: {
        id: string;
        title: string;
        author: string | null;
        cover_image_url: string | null;
    } | null;
    segment: {
        id: string;
        title: string | null;
    } | null;
};

interface UseHighlightsOptions {
    initialData?: HighlightWithContent[];
    limit?: number;
}

export interface HighlightsPage {
    data: HighlightWithContent[];
    nextCursor: string | null;
}

export class HighlightSearchRequestError extends Error {
    constructor(public readonly status: number) {
        super(status === 401 ? "Your signed-in session has changed. Please sign in again." : "Failed to fetch highlights");
    }
}

// Never repeat rejected reads. Allow a single delayed retry for a dropped
// connection or transient server error without an explicit server deadline.
function retryHighlightRead(failures: number, error: Error) {
    if (failures > 0 || error instanceof HighlightWaitError || error.name === "AbortError") return false;
    return error instanceof HighlightSearchRequestError ? error.status >= 500 : error instanceof TypeError;
}

interface UseInfiniteHighlightsOptions {
    initialPage?: HighlightsPage;
    enabled?: boolean;
    query?: string;
    itemType?: "note" | "highlight";
    color?: "yellow" | "blue" | "green" | "pink" | "purple" | "red";
    sort?: "newest" | "oldest";
}

// ----------------------------------------------------------------------------
// Fetch Highlights
// ----------------------------------------------------------------------------
export function useHighlights(contentItemId?: string, options?: UseHighlightsOptions) {
    const { user, sessionEpoch } = useAuthSessionIdentity();
    return useQuery({
        retry: retryHighlightRead,
        queryKey: ["highlights", contentItemId, options?.limit ?? null, user?.id ?? null, sessionEpoch],
        enabled: Boolean(user),
        queryFn: async ({ signal }): Promise<HighlightWithContent[]> => {
            const params = new URLSearchParams();

            if (contentItemId) {
                params.set("content_item_id", contentItemId);
            }

            if (options?.limit) {
                params.set("limit", String(options.limit));
            }

            const queryString = params.toString();
            const url = queryString
                ? `/api/library/highlights?${queryString}`
                : "/api/library/highlights";

            const res = await fetch(url, { signal });
            if (!res.ok) {
                if (res.status === 401) return []; // Not logged in
                checkHighlightLimit(res);
                throw new HighlightSearchRequestError(res.status);
            }

            const { data } = await res.json();
            return (data as HighlightWithContent[]).filter(row => row.user_id === user?.id);
        },
        initialData: options?.initialData,
    });
}

export function useHighlight(id: string | null, contentItemId: string) {
    const { user, sessionEpoch } = useAuthSessionIdentity();
    const query = useQuery({
        queryKey: ["highlight-target", user?.id, sessionEpoch, contentItemId, id],
        enabled: Boolean(user && id), retry: false,
        queryFn: async ({ signal }): Promise<HighlightWithContent | null> => {
            const res = await fetch(`/api/reader/highlights/${id}`, { signal, cache: "no-store" });
            if (res.status === 404) return null;
            if (!res.ok) throw new HighlightSearchRequestError(res.status);
            const { data } = await res.json();
            if (data.user_id !== user?.id || data.content_item_id !== contentItemId) return null;
            return data;
        },
    });
    return { ...query, requiresSignIn: user === null };
}

// ----------------------------------------------------------------------------
// Fetch Infinite Highlights
// ----------------------------------------------------------------------------
export function useInfiniteHighlights(contentItemId?: string, options?: UseInfiniteHighlightsOptions) {
    const { user, sessionEpoch } = useAuthSessionIdentity();
    const query = options?.query?.trim() ?? "";
    const itemType = options?.itemType;
    const color = options?.color;
    const sort = options?.sort ?? "newest";
    return useInfiniteQuery({
        retry: retryHighlightRead,
        queryKey: ["highlights", "infinite", user?.id ?? null, sessionEpoch, contentItemId ?? null, query, itemType ?? null, color ?? null, sort],
        queryFn: async ({ pageParam, signal }: { pageParam: string | null; signal: AbortSignal }): Promise<HighlightsPage> => {
            const params = new URLSearchParams({ limit: "30", sort });
            if (contentItemId) params.set("content_item_id", contentItemId);
            if (query) params.set("q", query);
            if (itemType) params.set("type", itemType);
            if (color) params.set("color", color);

            if (pageParam) {
                params.set("cursor", pageParam);
            }

            const url = `/api/library/highlights?${params.toString()}`;

            // React Query aborts this signal when the authenticated cache key
            // changes. Consuming it prevents a late page from an earlier
            // account/session being installed after the switch.
            const res = await fetch(url, { signal });
            if (!res.ok) {
                checkHighlightLimit(res);
                throw new HighlightSearchRequestError(res.status);
            }

            const page: HighlightsPage = await res.json();
            if (page.data.some(row => row.user_id !== user?.id)) throw new HighlightSearchRequestError(409);
            return page;
        },
        initialData: options?.initialPage && options.initialPage.data.every(row => row.user_id === user?.id)
            ? {
                pages: [options.initialPage],
                pageParams: [null],
            }
            : undefined,
        enabled: Boolean(user) && options?.enabled !== false,
        initialPageParam: null as string | null,
        getNextPageParam: (lastPage) => lastPage.nextCursor,
    });
}

// ----------------------------------------------------------------------------
// Create Highlight
// ----------------------------------------------------------------------------
interface CreateHighlightArgs {
    content_revision?: string | null;
    content_item_id: string;
    segment_id?: string;
    highlighted_text: string;
    note_body?: string;
    expected_user_id?: string;
    color?: string;
    anchor_start?: number;
    anchor_end?: number;
}

export interface HighlightConflictDetails {
    existingHighlightId: string;
    relationship: Exclude<HighlightRangeRelationship, "distinct" | "exact">;
}

export class HighlightConflictError extends Error {
    readonly details: HighlightConflictDetails;

    constructor(message: string, details: HighlightConflictDetails) {
        super(message);
        this.name = "HighlightConflictError";
        this.details = details;
    }
}

interface CreateHighlightResult {
    highlight: UserHighlight;
    disposition: "created" | "existing";
}

function getHighlightMutationError(errorData: unknown, fallbackMessage: string): Error {
    const response = errorData && typeof errorData === "object"
        ? errorData as {
            error?: {
                code?: unknown;
                message?: unknown;
                details?: {
                    existing_highlight_id?: unknown;
                    relationship?: unknown;
                };
            };
        }
        : {};
    const details = response.error?.details;
    const relationship = details?.relationship;

    if (
        response.error?.code === "CONFLICT"
        && typeof details?.existing_highlight_id === "string"
        && (
            relationship === "contained"
            || relationship === "contains"
            || relationship === "partial-overlap"
        )
    ) {
        return new HighlightConflictError(
            typeof response.error?.message === "string" ? response.error.message : fallbackMessage,
            {
                existingHighlightId: details.existing_highlight_id,
                relationship,
            }
        );
    }

    return new Error(
        typeof response.error?.message === "string" ? response.error.message : fallbackMessage
    );
}

export async function loadHighlightForUpdate(id: string): Promise<UserHighlight> {
    const response = await fetch(`/api/reader/highlights/${id}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not check the saved note. Your unfinished edits are kept; please retry.");
    const { data } = await response.json();
    return data as UserHighlight;
}

// Both optimistic writes and their rollback snapshots must stay in the
// originating session, even when another account has the same item cached.
function useHighlightScope() {
    const { user, sessionEpoch } = useAuthSessionIdentity();
    const ownerId = user?.id;
    const filter: QueryFilters = {
        queryKey: ["highlights"],
        predicate: ({ queryKey }) => {
            const index = queryKey[1] === "infinite" ? 2 : 3;
            return Boolean(ownerId) && queryKey[index] === ownerId && queryKey[index + 1] === sessionEpoch;
        },
    };
    return { ownerId, sessionEpoch, filter, targetFilter: { queryKey: ["highlight-target", ownerId, sessionEpoch] } };
}

export function useCreateHighlight() {
    const queryClient = useQueryClient();
    const { ownerId, sessionEpoch, filter, targetFilter } = useHighlightScope();

    return useMutation({
        // Writes are explicit. Never queue a stale change across a reconnect.
        networkMode: "always",
        retry: false,
        mutationFn: async (args: CreateHighlightArgs): Promise<CreateHighlightResult> => {
            const res = await fetch("/api/library/highlights", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...args, expected_user_id: args.expected_user_id ?? ownerId }),
            });

            checkHighlightLimit(res);
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw getHighlightMutationError(errorData, "Failed to create highlight");
            }

            const { data, disposition } = await res.json();
            if (!data?.id || data.user_id !== ownerId || data.content_item_id !== args.content_item_id
                || (disposition !== "existing" && disposition !== "created")
                || (disposition === "created" && args.note_body !== undefined
                    && (data.note_body !== args.note_body.trim() || data.segment_id !== (args.segment_id ?? null)
                        || data.anchor_start !== (args.anchor_start ?? null) || data.anchor_end !== (args.anchor_end ?? null)))) {
                throw new Error("Could not confirm save. Reopen the passage to check it.");
            }
            return {
                highlight: data as UserHighlight,
                disposition: disposition === "existing" ? "existing" : "created",
            };
        },
        onMutate: async (newArgs) => {
            if (!ownerId || (newArgs.expected_user_id && newArgs.expected_user_id !== ownerId)) {
                throw new Error("Your account changed. Reopen this note.");
            }
            const release = beginHighlightWrite(queryClient, `create:${ownerId}:${sessionEpoch}`,
                [newArgs.content_item_id, newArgs.segment_id, newArgs.anchor_start, newArgs.anchor_end].join(":"));
            const affected: QueryFilters = {
                ...filter,
                predicate: query => {
                    const key = query.queryKey;
                    const title = key[1] === "infinite" ? key[4] : key[1];
                    return !!filter.predicate?.(query) && (title == null || title === newArgs.content_item_id);
                },
            };
            await queryClient.cancelQueries(affected);

            const previousData = queryClient.getQueriesData(affected);

            // Create a temporary optimistic highlight
            const optimisticHighlight: HighlightWithContent = {
                id: `temp-${crypto.randomUUID()}`,
                user_id: ownerId ?? "",
                content_item_id: newArgs.content_item_id,
                content_revision: newArgs.content_revision ?? null,
                segment_id: newArgs.segment_id || null,
                highlighted_text: newArgs.highlighted_text,
                note_body: newArgs.note_body || null,
                color: newArgs.color || (newArgs.note_body ? "blue" : "yellow"),
                anchor_start: newArgs.anchor_start ?? null,
                anchor_end: newArgs.anchor_end ?? null,
                created_at: new Date().toISOString(),
                updated_at: null,
                content_item: null,
                segment: null,
            };

            previousData.forEach(([queryKey, oldData]) => {
                if (!Array.isArray(oldData)) return;

                const queryContentId = queryKey[1];
                if (queryContentId !== undefined && queryContentId !== newArgs.content_item_id) {
                    return;
                }

                queryClient.setQueryData<HighlightWithContent[]>(
                    queryKey,
                    [optimisticHighlight, ...oldData]
                );
            });

            return { affected, temporaryId: optimisticHighlight.id, release };
        },
        onError: (_err, _newArgs, context) => {
            if (!context) return;
            // Remove only this optimistic row. A different save might have
            // completed while this one was waiting for its response.
            queryClient.setQueriesData<HighlightWithContent[]>(context.affected, rows =>
                Array.isArray(rows) ? rows.filter(row => row.id !== context.temporaryId) : rows);
        },
        onSettled: (result, error, args, context) => {
            if (!context) return;
            context.release(error);
            if (error instanceof HighlightWaitError) return;
            // Only the Reader loads the complete 50-row title. Its new row
            // needs no join. Filtered Notes pages still require server order.
            const readerKey = ["highlights", args.content_item_id, 50, ownerId, sessionEpoch];
            let replaced = false;
            if (result?.disposition === "created" && result.highlight.user_id === ownerId) {
                queryClient.setQueryData<HighlightWithContent[]>(readerKey, rows => {
                    if (!rows?.some(row => row.id === context.temporaryId)) return undefined;
                    replaced = true;
                    return rows.map(row => row.id === context.temporaryId ? { ...row, ...result.highlight } : row);
                });
            }
            if (replaced) {
                // Revalidate on the next visit without a second round trip on Save.
                void queryClient.invalidateQueries({ queryKey: readerKey, exact: true, refetchType: "none" });
            }
            void queryClient.invalidateQueries({
                ...context.affected,
                predicate: query => !!context.affected.predicate?.(query) && !(replaced
                    && query.queryKey[1] === args.content_item_id && query.queryKey[2] === 50),
            });
            if (!replaced) void queryClient.invalidateQueries({ queryKey: [...targetFilter.queryKey, args.content_item_id] });
        },
    });
}

// ----------------------------------------------------------------------------
// Delete Highlight
// ----------------------------------------------------------------------------
export function useDeleteHighlight() {
    const queryClient = useQueryClient();
    const { filter, targetFilter } = useHighlightScope();

    return useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`/api/library/highlights/${id}`, {
                method: "DELETE",
            });

            if (!res.ok) {
                throw new Error("Failed to delete highlight");
            }

            return id;
        },
        onMutate: async (deletedId) => {
            // Cancel any in-flight refetches so they don't overwrite our optimistic update
            await queryClient.cancelQueries(filter);

            // Snapshot current cache for rollback
            const previousData = queryClient.getQueriesData(filter);

            // Optimistically remove the highlight from ALL explicitly matched queries
            previousData.forEach(([queryKey, oldData]) => {
                if (Array.isArray(oldData)) {
                    queryClient.setQueryData(
                        queryKey,
                        oldData.filter((h: HighlightWithContent) => h.id !== deletedId)
                    );
                } else if (oldData && typeof oldData === "object" && "pages" in oldData) {
                    const infiniteData = oldData as { pages: { data: HighlightWithContent[]; nextCursor: string | null }[]; pageParams: unknown[] };
                    queryClient.setQueryData(
                        queryKey,
                        {
                            ...infiniteData,
                            pages: infiniteData.pages.map(page => ({
                                ...page,
                                data: page.data.filter((h: HighlightWithContent) => h.id !== deletedId)
                            }))
                        }
                    );
                }
            });

            return { previousData };
        },
        onError: (_err, _deletedId, context) => {
            // Rollback to previous cache on failure
            if (context?.previousData) {
                context.previousData.forEach(([queryKey, data]) => {
                    queryClient.setQueryData(queryKey, data);
                });
            }
        },
        onSettled: () => {
            // Always refetch after mutation to ensure server consistency
            queryClient.invalidateQueries(filter);
            queryClient.invalidateQueries(targetFilter);
        },
    });
}

// ----------------------------------------------------------------------------
// Update Highlight
// ----------------------------------------------------------------------------
interface UpdateHighlightArgs {
    id: string;
    expected_user_id?: string;
    expected?: import("@/lib/note-draft").NoteBaseline;
    note_body?: string | null;
    color?: string;
    highlighted_text?: string;
    anchor_start?: number;
    anchor_end?: number;
}

export function useUpdateHighlight() {
    const queryClient = useQueryClient();
    const { ownerId, sessionEpoch, filter, targetFilter } = useHighlightScope();

    return useMutation({
        // Writes are explicit. Never queue a stale change across a reconnect.
        networkMode: "always",
        retry: false,
        mutationFn: async (args: UpdateHighlightArgs) => {
            const res = await fetch(`/api/library/highlights/${args.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    expected: args.expected,
                    expected_user_id: args.expected_user_id ?? ownerId,
                    note_body: args.note_body,
                    color: args.color,
                    highlighted_text: args.highlighted_text,
                    anchor_start: args.anchor_start,
                    anchor_end: args.anchor_end,
                }),
            });

            checkHighlightLimit(res);
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw getHighlightMutationError(errorData, "Failed to update highlight");
            }

            const { data } = await res.json();
            if (data?.id !== args.id || data.user_id !== ownerId
                || (args.note_body !== undefined && data.note_body !== args.note_body)
                || (args.color !== undefined && data.color !== args.color)) {
                throw new Error("Could not confirm save. Reopen the passage to check it.");
            }
            return data as UserHighlight;
        },
        onMutate: async (updatedArgs) => {
            if (!ownerId || (updatedArgs.expected_user_id && updatedArgs.expected_user_id !== ownerId)) {
                throw new Error("Your account changed. Reopen this note.");
            }
            // Cancel any in-flight refetches
            const release = beginHighlightWrite(queryClient, `update:${ownerId}:${sessionEpoch}:${updatedArgs.id}`, updatedArgs.id);
            await queryClient.cancelQueries(filter);

            // Snapshot current cache for rollback
            const previousData = queryClient.getQueriesData(filter);

            // Optimistically update the highlight across ALL matches
            previousData.forEach(([queryKey, oldData]) => {
                const mapHighlight = (h: HighlightWithContent) => {
                    if (h.id === updatedArgs.id) {
                        return {
                            ...h,
                            note_body: updatedArgs.note_body !== undefined ? updatedArgs.note_body : h.note_body,
                            color: updatedArgs.color !== undefined ? updatedArgs.color : h.color,
                            highlighted_text: updatedArgs.highlighted_text !== undefined
                                ? updatedArgs.highlighted_text
                                : h.highlighted_text,
                            anchor_start: updatedArgs.anchor_start !== undefined
                                ? updatedArgs.anchor_start
                                : h.anchor_start,
                            anchor_end: updatedArgs.anchor_end !== undefined
                                ? updatedArgs.anchor_end
                                : h.anchor_end,
                            updated_at: new Date().toISOString(),
                        };
                    }
                    return h;
                };

                if (Array.isArray(oldData)) {
                    queryClient.setQueryData(
                        queryKey,
                        oldData.map(mapHighlight)
                    );
                } else if (oldData && typeof oldData === "object" && "pages" in oldData) {
                    const infiniteData = oldData as { pages: { data: HighlightWithContent[]; nextCursor: string | null }[]; pageParams: unknown[] };
                    queryClient.setQueryData(
                        queryKey,
                        {
                            ...infiniteData,
                            pages: infiniteData.pages.map(page => ({
                                ...page,
                                data: page.data.map(mapHighlight)
                            }))
                        }
                    );
                }
            });

            return { previousData, release };
        },
        onError: (_err, _updatedArgs, context) => {
            // Rollback to previous cache on failure
            if (context?.previousData) {
                context.previousData.forEach(([queryKey, data]) => {
                    queryClient.setQueryData(queryKey, data);
                });
            }
        },
        onSettled: (_data, error, _args, context) => {
            if (!context) return;
            context.release(error);
            if (error instanceof HighlightWaitError) return;
            // Always refetch after mutation to ensure server consistency
            queryClient.invalidateQueries(filter);
            queryClient.invalidateQueries(targetFilter);
        },
    });
}
