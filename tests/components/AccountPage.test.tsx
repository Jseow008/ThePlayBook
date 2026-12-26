import { render, screen } from "@testing-library/react";
import { AccountPage } from "@/components/ui/AccountPage";

const auth = vi.hoisted(() => ({ user: undefined as { id: string } | null | undefined, refresh: vi.fn() }));
vi.mock("@/hooks/useAuthUser", () => ({ useAuthUser: () => auth.user }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: auth.refresh }) }));

it("withholds server-rendered identity and notes until the active account matches", () => {
    const page = (owner: string) => <AccountPage ownerId={owner}><div>Private profile and notes for {owner}</div></AccountPage>;
    const view = render(page("a"));
    expect(screen.queryByText(/Private/)).toBeNull();
    expect(auth.refresh).not.toHaveBeenCalled();
    auth.user = { id: "a" };
    view.rerender(page("a"));
    expect(screen.getByText(/for a/)).toBeVisible();
    auth.user = { id: "b" };
    view.rerender(page("a"));
    expect(screen.queryByText(/Private/)).toBeNull();
    view.rerender(page("a"));
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    view.rerender(page("b"));
    expect(screen.getByText(/for b/)).toBeVisible();
    auth.user = null;
    view.rerender(page("b"));
    expect(screen.queryByText(/Private/)).toBeNull();
    expect(auth.refresh).toHaveBeenCalledTimes(2);
});
