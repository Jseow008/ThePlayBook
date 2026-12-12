import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("LandingPageRoute", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    it("renders the public landing page without touching the server auth client", async () => {
        const createServerClientMock = vi.fn();
        const lower = vi.fn();
        const upper = vi.fn();

        vi.doMock("@/lib/supabase/server", () => ({
            createClient: createServerClientMock,
        }));

        vi.doMock("@/lib/supabase/public-server", () => ({
            createPublicServerClient: () => ({
                from: (table: string) => {
                    if (table !== "content_item") {
                        throw new Error(`Unexpected table: ${table}`);
                    }

                    let isCountQuery = false;
                    let isRecent = false;
                    const builder = {
                        select: vi.fn(),
                        eq: vi.fn(),
                        is: vi.fn(),
                        gte: (field: string, value: string) => {
                            lower(field, value);
                            isRecent = true;
                            return builder;
                        },
                        lte: (field: string, value: string) => {
                            upper(field, value);
                            return builder;
                        },
                        order: vi.fn(),
                        limit: vi.fn(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { title: "Atomic Habits" } }),
                        range: vi.fn().mockResolvedValue({ data: [{ author: "Steven Bartlett with Guest" }, { author: "Someone with Lex Fridman" }, { author: "Steven Bartlett" }] }),
                    };
                    builder.select.mockImplementation((_: string, options?: { count?: string; head?: boolean }) => {
                        isCountQuery = Boolean(options?.count === "exact" && options?.head);
                        return builder;
                    });
                    builder.eq.mockReturnValue(builder);
                    builder.is.mockImplementation(() => (
                        isCountQuery
                            ? Promise.resolve({ count: isRecent ? 3 : 24 })
                            : builder
                    ));
                    builder.order.mockReturnValue(builder);
                    builder.limit.mockResolvedValue({
                        data: [{ id: "featured-1", title: "Featured" }],
                    });
                    return builder;
                },
                rpc: vi.fn().mockResolvedValue({
                    data: [{ category: "Business", count: 8 }],
                }),
            }),
        }));

        vi.doMock("@/components/ui/LandingPage", () => ({
            LandingPage: ({ featuredItems, totalContentCount, recentCount, shows, demoSource }: { demoSource: { title: string }; featuredItems: Array<{ title: string }>; totalContentCount: number; recentCount: number; shows: { name: string }[] }) => (
                <div>
                    <span>{demoSource.title}</span>
                    <span>{featuredItems[0]?.title}</span>
                    <span>{totalContentCount} total</span>
                    <span>{recentCount} recent</span>
                    <span>Shows: {shows.map(show => show.name).join(", ")}</span>
                </div>
            ),
        }));

        const landingModule = await import("@/app/page");

        render(await landingModule.default());

        expect(screen.getByText("Atomic Habits")).toBeInTheDocument();
        expect(screen.getByText("Featured")).toBeInTheDocument();
        expect(screen.getByText("24 total")).toBeInTheDocument();
        expect(screen.getByText("3 recent")).toBeInTheDocument();
        expect(lower).toHaveBeenCalledWith("published_at", expect.any(String));
        expect(upper).toHaveBeenCalledWith("published_at", expect.any(String));
        expect(Date.parse(upper.mock.calls[0][1]) - Date.parse(lower.mock.calls[0][1])).toBe(7 * 86_400_000);
        expect(screen.getByText("Shows: The Diary of a CEO")).toBeInTheDocument();
        expect(createServerClientMock).not.toHaveBeenCalled();
    });
});
