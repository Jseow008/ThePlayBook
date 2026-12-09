import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BrowseReadingPanel } from "@/components/ui/BrowseReadingPanel";
import { useReadingTimer } from "@/hooks/useReadingTimer";

vi.mock("@/hooks/useAuthUser", () => ({
    useAuthUser: () => ({ id: "reader" }),
}));

vi.mock("@/hooks/useReadingProgress", () => ({
    useReadingProgress: () => ({ inProgressIds: [], isLoaded: true, user: { id: "reader" } }),
}));

vi.mock("@/hooks/use-content-queries", () => ({
    useBatchContentItems: () => ({ data: [] }),
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

function Reader() {
    const { secondsRead } = useReadingTimer("test-title");
    return <span>Reading seconds {secondsRead}</span>;
}

function renderRoute(client: QueryClient, browse: boolean) {
    return (
        <QueryClientProvider client={client}>
            {browse ? <BrowseReadingPanel /> : <Reader />}
        </QueryClientProvider>
    );
}

it("reuses fresh reading activity when returning to Browse", async () => {
    const history = vi.fn(async () => Response.json([]));
    vi.stubGlobal("fetch", history);
    const client = new QueryClient();

    try {
        const view = render(renderRoute(client, true));
        await screen.findByText("No reading days yet this week");
        view.rerender(renderRoute(client, false));
        view.rerender(renderRoute(client, true));

        expect(screen.getByText("No reading days yet this week")).toBeVisible();
        expect(history).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
        client.clear();
    }
});

it.each(["new day", "failed write", "other account"] as const)(
    "refreshes only for a confirmed first read for this account (%s)",
    async (scenario) => {
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-10T00:00:00Z"));
        const yesterday = { activity_date: "2026-12-09", duration_seconds: 42 };
        const today = { activity_date: "2026-12-10", duration_seconds: 1 };
        const write = Promise.withResolvers<Response>();
        let confirmed = false;
        const history = vi.fn(async () => Response.json(confirmed ? [yesterday, today] : [yesterday]));
        const log = vi.fn()
            .mockReturnValueOnce(write.promise)
            .mockImplementation(async () => Response.json({
                success: true, user_id: "reader", activity_date: today.activity_date,
            }));
        vi.stubGlobal("fetch", (url: string) => {
            if (url.startsWith("/api/activity/history?")) return history();
            if (url === "/api/activity/log") return log();
            if (url === "/api/activity/anonymous-session") return Promise.resolve(Response.json({}));
            throw new Error(`Unexpected fetch: ${url}`);
        });
        const client = new QueryClient();
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

        try {
            const view = render(renderRoute(client, true));
            await screen.findByText("reading day this week");

            view.rerender(renderRoute(client, false));
            await screen.findByText("Reading seconds 1", {}, { timeout: 3000 });
            view.rerender(renderRoute(client, true));
            await waitFor(() => expect(log).toHaveBeenCalledTimes(1));
            expect(history).toHaveBeenCalledTimes(1);

            await act(async () => {
                confirmed = scenario === "new day";
                write.resolve(scenario === "failed write"
                    ? new Response(null, { status: 500 })
                    : Response.json({
                        success: true,
                        user_id: scenario === "other account" ? "different-reader" : "reader",
                        activity_date: today.activity_date,
                    }));
            });

            if (scenario === "new day") {
                await screen.findByText("reading days this week");
                expect(screen.getByText("2")).toBeVisible();
                expect(history).toHaveBeenCalledTimes(2);

                view.rerender(renderRoute(client, false));
                await screen.findByText("Reading seconds 1", {}, { timeout: 3000 });
                view.rerender(renderRoute(client, true));
                await waitFor(() => expect(log).toHaveBeenCalledTimes(2));
                expect(history).toHaveBeenCalledTimes(2);
            } else {
                if (scenario === "failed write") expect(consoleError).toHaveBeenCalledTimes(1);
                expect(screen.getByText("reading day this week")).toBeVisible();
                expect(history).toHaveBeenCalledTimes(1);
            }
        } finally {
            cleanup();
            client.clear();
        }
    },
);
