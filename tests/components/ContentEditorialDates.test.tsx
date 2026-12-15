import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContentWorkbenchClient } from "@/components/admin/ContentWorkbenchClient";
import { DEFAULT_ADMIN_CONTENT_VIEW_STATE } from "@/lib/admin-content-query";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
    usePathname: () => "/admin/content",
    useSearchParams: () => new URLSearchParams(),
}));

describe("editorial dates in the admin catalogue", () => {
    it.each([null, "2026-05-10T12:00:00Z"])("shows %s in the mobile card and desktop row", (date) => {
        const item = {
            id: "summary", title: "Test summary", status: "draft" as const, type: "article",
            author: null, audio_url: null, is_featured: false, narration_status: null,
            narration_error: null, narration_requested_at: null, narration_started_at: null,
            narration_completed_at: null, deleted_at: null, created_at: "2025-01-01T12:00:00Z",
            updated_at: "2026-12-16T12:00:00Z", content_updated_at: date,
        };
        render(<ContentWorkbenchClient items={[item]} aiReadinessById={{}} narrationEstimatesById={{}}
            narrationWarning="" totalItems={1} totalPages={1} currentPage={1} pageSize={25}
            returnTo="/admin/content" searchQuery="" viewState={DEFAULT_ADMIN_CONTENT_VIEW_STATE} />);
        const expected = date
            ? new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
            : "\u2014";
        for (const layout of [screen.getByRole("article"), screen.getByTestId("admin-content-table-scroll")]) {
            expect(within(layout).getByText("Updated").nextElementSibling?.textContent).toBe(expected);
        }
    });
});
