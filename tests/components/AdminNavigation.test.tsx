import { render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";
import { AdminPrimaryNav } from "@/components/admin/AdminPrimaryNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/content", useRouter: () => ({}) }));

it("keeps Admin links named with the mobile icons alone and identifies the current page", () => {
    render(<><AdminPrimaryNav /><AdminLogoutButton /></>);
    const logout = screen.getByRole("button", { name: "Logout" });
    logout.querySelector("span")!.hidden = true;
    expect(logout).toHaveAccessibleName("Logout");
    const nav = within(screen.getByRole("navigation", { name: "Admin" }));
    expect(nav.getAllByRole("link")).toHaveLength(6);
    for (const link of nav.getAllByRole("link")) {
        const label = link.querySelector("span")!;
        label.hidden = true;
        expect(link).toHaveAccessibleName(label.textContent!);
    }
    expect(nav.getByRole("link", { current: "page" })).toHaveAccessibleName("Content");
});
