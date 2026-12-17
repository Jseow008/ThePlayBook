import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LibraryToolbar } from "@/components/ui/LibraryToolbar";

describe("LibraryToolbar", () => {
    it("renders mobile controls as stacked filter and sort groups without horizontal scrolling", () => {
        render(
            <LibraryToolbar
                searchQuery=""
                onSearchChange={vi.fn()}
                activeFilter="all"
                onFilterChange={vi.fn()}
                activeSort="newest"
                onSortChange={vi.fn()}
            />
        );

        const controls = screen.getByTestId("library-toolbar-controls");
        const filters = screen.getByTestId("library-toolbar-filters");
        const sort = screen.getByTestId("library-toolbar-sort");

        expect(controls).toHaveClass("flex-wrap");
        expect(controls).toHaveClass("lg:flex-nowrap");
        expect(controls).not.toHaveClass("overflow-x-auto");
        expect(controls).not.toHaveClass("scrollbar-hide");

        expect(filters).toHaveClass("flex-wrap");
        expect(filters).toHaveClass("gap-2");
        expect(filters).toHaveClass("lg:rounded-full");

        for (const label of ["all", "book", "podcast", "article", "video"]) {
            expect(screen.getByRole("button", { name: label })).toHaveClass("touch-target-44");
        }

        expect(sort).toHaveClass("h-11", "lg:h-9", "shrink-0");
        expect(screen.getByRole("textbox", { name: "Search library items" })).toHaveAttribute(
            "placeholder",
            "Search library items…"
        );
        expect(screen.getByRole("combobox", { name: "Sort library items" })).toHaveClass("h-11", "lg:h-9");
        expect(screen.getByRole("button", { name: "all" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: "all" })).toHaveClass("app-choice");
        expect(screen.getByRole("button", { name: "video" })).toHaveAttribute("aria-pressed", "false");
    });

    it("keeps filter and sort interactions working", () => {
        const onFilterChange = vi.fn();
        const onSortChange = vi.fn();

        render(
            <LibraryToolbar
                searchQuery=""
                onSearchChange={vi.fn()}
                activeFilter="all"
                onFilterChange={onFilterChange}
                activeSort="newest"
                onSortChange={onSortChange}
            />
        );

        fireEvent.click(screen.getByRole("button", { name: "podcast" }));
        fireEvent.change(screen.getByRole("combobox", { name: "Sort library items" }), { target: { value: "title" } });

        expect(onFilterChange).toHaveBeenCalledWith("podcast");
        expect(onSortChange).toHaveBeenCalledWith("title");
    });

    it("supports contextual search copy", () => {
        render(
            <LibraryToolbar
                searchQuery=""
                onSearchChange={vi.fn()}
                activeFilter="video"
                onFilterChange={vi.fn()}
                activeSort="newest"
                onSortChange={vi.fn()}
                searchLabel="Search saved items"
                searchPlaceholder="Search saved items…"
            />
        );

        expect(screen.getByRole("textbox", { name: "Search saved items" })).toHaveAttribute(
            "placeholder",
            "Search saved items…"
        );
        expect(screen.getByRole("button", { name: "video" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: "video" })).toHaveClass("app-choice");
    });
});
