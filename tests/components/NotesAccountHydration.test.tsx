import { act, render } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { format } from "date-fns";
import { BrainClientPage } from "@/app/(public)/notes/client-page";
import { AccountPage } from "@/components/ui/AccountPage";
import type { ReflectionWithContent } from "@/hooks/useReflections";

const auth = vi.hoisted(() => ({ user: undefined as { id: string } | null | undefined, refresh: vi.fn() }));
vi.mock("@/hooks/useAuthUser", () => ({
    useAuthUser: () => auth.user,
    useAuthSessionIdentity: () => ({ user: auth.user, sessionEpoch: 1 }),
}));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: auth.refresh, replace: vi.fn() }),
    usePathname: () => "/notes",
    useSearchParams: () => new URLSearchParams("type=reflection"),
}));

const createdAt = "2026-11-14T16:43:01.133Z";
function reflection(owner: string): ReflectionWithContent {
    return {
        id: owner, user_id: owner, content_item_id: "item", content_revision: null,
        prompt: "Prompt", reflection_text: "Private note for " + owner, created_at: createdAt,
        updated_at: createdAt, content_item: { id: "item", title: "Example", author: null, cover_image_url: null },
    };
}

function notes(client: QueryClient) {
    return (
        <QueryClientProvider client={client}>
            <AccountPage ownerId="a" prerender>
                <BrainClientPage initialOwnerId="a" initialPage={{ data: [], nextCursor: null }}
                    initialReflections={[reflection("a"), reflection("b")]} />
            </AccountPage>
        </QueryClientProvider>
    );
}

beforeEach(() => {
    auth.user = undefined;
    auth.refresh.mockClear();
    window.history.replaceState(null, "", "/notes?type=reflection");
});

it.each(["before", "after"])("hydrates UTC privately when the owner resolves %s hydration", async timing => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
        container.innerHTML = renderToString(notes(new QueryClient()));
        const stamp = container.querySelector("time");
        expect(stamp).toHaveTextContent("Nov 14, 4:43 PM UTC");
        expect(stamp).not.toBeVisible();
        expect(stamp?.closest("[inert]")).not.toBeNull();
        expect(container).toHaveTextContent("Private note for a");
        expect(container).not.toHaveTextContent("Private note for b");
        if (timing === "before") auth.user = { id: "a" };
        await act(async () => { root = hydrateRoot(container, notes(client), { onRecoverableError }); });
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(client.getQueryData(["reflections", null, null])).toBeUndefined();
        auth.user = { id: "a" };
        await act(async () => root?.render(notes(client)));
        expect(container.querySelector("time")).toBeVisible();
        expect(container.querySelector("time")).toHaveTextContent(format(new Date(createdAt), "MMM d, h:mm a"));
        expect(container).not.toHaveTextContent("Private note for b");
        auth.user = { id: "b" };
        await act(async () => root?.render(notes(client)));
        expect(container).not.toHaveTextContent("Private note for a");
        expect(auth.refresh).toHaveBeenCalledOnce();
    } finally {
        await act(async () => root?.unmount());
        container.remove();
        client.clear();
    }
});

it("never mounts cached Notes on a client navigation with an unresolved or different owner", () => {
    const client = new QueryClient();
    const view = render(notes(client));
    expect(view.container.querySelector("time")).toBeNull();
    auth.user = { id: "b" };
    view.rerender(notes(client));
    expect(view.container.querySelector("time")).toBeNull();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
});
