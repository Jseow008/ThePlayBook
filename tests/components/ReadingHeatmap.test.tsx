import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { format } from "date-fns";
import { ReadingHeatmap } from "@/components/ui/ReadingHeatmap";

afterEach(() => vi.unstubAllGlobals());

describe("reading activity controls", () => {
    it("describes the help button and dismisses the hint with Escape", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([])));
        render(<ReadingHeatmap />);
        const trigger = await screen.findByRole("button", { name: "How we count sessions" });
        expect(screen.queryByRole("tooltip")).toBeNull();
        fireEvent.focus(trigger);
        expect(trigger).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
        fireEvent.keyDown(trigger, { key: "Escape" });
        expect(screen.queryByRole("tooltip")).toBeNull();
        fireEvent.click(trigger);
        expect(screen.getByRole("tooltip")).toBeVisible();
        fireEvent.blur(trigger);
        expect(screen.queryByRole("tooltip")).toBeNull();
        expect(screen.getByRole("link", { name: "Start Reading" }).querySelector("button")).toBeNull();
    });

    it("exposes one tab stop and navigates by day or week, including a partial first week", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
            { activity_date: format(new Date(), "yyyy-MM-dd"), duration_seconds: 120 },
        ])));
        render(<ReadingHeatmap />);
        const year = await screen.findByRole("button", { name: "1 Year" });
        fireEvent.click(year);
        expect(year).toHaveAttribute("aria-pressed", "true");
        const chart = screen.getByRole("group", { name: /Daily reading/ });
        const cells = within(chart).getAllByRole("button", { hidden: true });
        expect(cells.length).toBeGreaterThanOrEqual(365);
        expect(cells.filter(cell => cell.tabIndex === 0)).toEqual([cells[0]]);
        fireEvent.keyDown(cells[0], { key: "ArrowRight" });
        expect(cells[7]).toHaveFocus();
        fireEvent.keyDown(cells[7], { key: "ArrowDown" });
        expect(cells[8]).toHaveFocus();
        expect(cells.filter(cell => cell.tabIndex === 0)).toEqual([cells[8]]);
        await waitFor(() => expect(screen.getByRole("tooltip")).toBeVisible());
        fireEvent.keyDown(cells[8], { key: "Escape" });
        expect(screen.queryByRole("tooltip")).toBeNull();
    });
});
