import { useAuthUser } from "@/hooks/useAuthUser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserReflection } from "@/types/database";

export type ReflectionWithContent = UserReflection & {
    content_item: {
        id: string;
        title: string;
        author: string | null;
        cover_image_url: string | null;
    } | null;
};

export function useReflections(contentItemId?: string, initialData?: ReflectionWithContent[], initialOwnerId?: string) {
    const user = useAuthUser();
    return useQuery({
        queryKey: ["reflections", contentItemId ?? null, user?.id ?? null],
        enabled: Boolean(user),
        queryFn: async ({ signal }): Promise<ReflectionWithContent[]> => {
            const search = contentItemId ? `?content_item_id=${encodeURIComponent(contentItemId)}` : "";
            const response = await fetch(`/api/reader/reflections${search}`, { signal });
            if (!response.ok) {
                if (response.status === 401) return [];
                throw new Error("Failed to load reflections");
            }
            const { data } = await response.json();
            return (data as ReflectionWithContent[]).filter(row => row.user_id === user?.id);
        },
        // SSR has a verified owner before browser auth resolves. Placeholder
        // rows are observer-only and never populate the anonymous cache.
        placeholderData: user === undefined && initialOwnerId
            ? initialData?.filter(row => row.user_id === initialOwnerId) : undefined,
        initialData: user ? initialData?.filter(row => row.user_id === user.id) : undefined,
    });
}

interface SaveReflectionArgs {
    expected_user_id: string;
    content_revision?: string | null;
    content_item_id: string;
    prompt: string;
    reflection_text: string;
}

interface UpdateReflectionArgs {
    id: string;
    reflection_text: string;
}

export function useSaveReflection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (args: SaveReflectionArgs): Promise<UserReflection> => {
            const response = await fetch("/api/library/reflections", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(args),
            });
            if (!response.ok) {
                const body = await response.json().catch(() => ({}));
                throw new Error(body?.error?.message || "Failed to save reflection");
            }
            const { data } = await response.json();
            return data as UserReflection;
        },
        onSuccess: (_reflection, variables) => {
            void queryClient.invalidateQueries({ queryKey: ["reflections"] });
            void queryClient.invalidateQueries({ queryKey: ["reflections", variables.content_item_id] });
        },
    });
}

export function useUpdateReflection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, reflection_text }: UpdateReflectionArgs): Promise<UserReflection> => {
            const response = await fetch(`/api/library/reflections/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reflection_text }),
            });
            if (!response.ok) {
                const body = await response.json().catch(() => ({}));
                throw new Error(body?.error?.message || "Failed to update reflection");
            }
            const { data } = await response.json();
            return data as UserReflection;
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["reflections"] });
        },
    });
}

export function useDeleteReflection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: string) => {
            const response = await fetch(`/api/library/reflections/${id}`, {
                method: "DELETE",
            });
            if (!response.ok) {
                const body = await response.json().catch(() => ({}));
                throw new Error(body?.error?.message || "Failed to delete reflection");
            }
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["reflections"] });
        },
    });
}
