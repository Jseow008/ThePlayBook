import { render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { AdminPrimaryNav } from "@/components/admin/AdminPrimaryNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/content" }));

it("keeps Admin links named with the mobile icons alone and identifies the current page", () => {
    render(<AdminPrimaryNav />);
    const nav = within(screen.getByRole("navigation", { name: "Admin" }));
    for (const link of nav.getAllByRole("link")) {
        const label = link.querySelector("span")!;
        label.hidden = true;
        expect(link).toHaveAccessibleName(label.textContent!);
    }
    expect(nav.getByRole("link", { current: "page" })).toHaveAccessibleName("Content");
});
