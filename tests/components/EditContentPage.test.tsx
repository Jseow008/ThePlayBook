import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import EditContentPage from "@/app/admin/content/[id]/edit/page";

const mocks = vi.hoisted(() => ({
    from: vi.fn(),
    form: vi.fn<(props: { initialData: object }) => null>(() => null),
    contributors: vi.fn<(props: object) => null>(() => null),
}));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({ from: mocks.from }) }));
vi.mock("@/lib/server/content-requests", () => ({ fetchPublishedContentOptions: async () => [] }));
vi.mock("@/lib/server/admin-series", () => ({ getAdminSeriesOptions: async () => [] }));
vi.mock("@/lib/server/admin-ai-readiness", () => ({ getAdminAiReadinessMap: async () => ({}) }));
vi.mock("@/lib/server/narration-estimate", () => ({ toNarrationEstimate: () => null }));
vi.mock("@/components/admin/ContentVersionActions", () => ({ ContentVersionActions: () => null }));
vi.mock("@/components/admin/ReplaceContentPanel", () => ({ ReplaceContentPanel: () => null }));
vi.mock("@/components/admin/ContentForm", () => ({ ContentForm: mocks.form }));
vi.mock("@/components/admin/ContentContributors", () => ({ ContentContributors: mocks.contributors }));

it("keeps designated speakers, section identities and the write token when duration is derived", async () => {
    const credits = [{ id: "speaker", name: "Sam Bell", role: "host", is_default_speaker: true }];
    const segments = [
        { id: "live", order_index: 0, title: "First", markdown_body: "Active", deleted_at: null },
        { id: "removed", order_index: 1, title: "Second", markdown_body: "Old", deleted_at: "2026-11-30" },
    ];
    const item = {
        id: "episode", type: "podcast", title: "Discussion", author: "Sam Bell with Lee Tan",
        status: "verified", duration_seconds: 900, updated_at: "2026-12-15", content_updated_at: "2026-12-01",
        quick_mode_json: { key_takeaways: ["Idea"] }, segments, artifacts: [],
    };
    mocks.from.mockImplementation((table: string) => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        single: async () => ({ data: item }),
        data: table === "content_contributor" ? credits : [],
        count: 0,
    }));

    render(await EditContentPage({ params: Promise.resolve({ id: item.id }) }));
    expect(mocks.contributors.mock.calls[0][0]).toMatchObject({
        initial: credits, byline: item.author, contentId: item.id,
    });
    const { initialData } = mocks.form.mock.calls[0][0];
    expect(initialData).toMatchObject({
        source_updated_at: item.updated_at, segments, quick_mode_json: item.quick_mode_json,
    });
    expect(initialData).not.toHaveProperty("duration_seconds");
});
