import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { ReflectionComposer } from "@/components/reader/ReflectionComposer";

const auth = vi.hoisted(() => ({ user: { id: "a" } as { id: string } | null }));
vi.mock("@/hooks/useAuthUser", () => ({ useAuthUser: () => auth.user }));
beforeEach(() => {
    auth.user = { id: "a" };
    sessionStorage.clear();
});

vi.mock("@/hooks/useReflections", () => ({
    useSaveReflection: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteReflection: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

it("labels the reflection field, describes its limit, and restores focus on Escape", async () => {
    function Harness() {
        const [open, setOpen] = useState(false);
        return <><button onClick={() => setOpen(true)}>Write reflection</button>
            <ReflectionComposer contentId="synthetic" contentTitle="Synthetic source" readerTheme="dark"
                isOpen={open} isAuthenticated existingReflection={null} onClose={() => setOpen(false)} onSaved={() => {}} />
        </>;
    }
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Write reflection" });
    opener.focus();
    fireEvent.click(opener);
    const field = await screen.findByRole("textbox", { name: "What idea do you want to remember from this?" });
    expect(field).toHaveAccessibleDescription("Private to you. Maximum 1000 characters.");
    await waitFor(() => expect(field).toHaveFocus());
    fireEvent.change(field, { target: { value: "One synthetic idea" } });
    expect(screen.getByText("18 / 1000")).not.toHaveAttribute("aria-live");
    fireEvent.keyDown(field, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
});

const props = {
    contentId: "item", contentTitle: "Title", readerTheme: "dark", isOpen: true, isAuthenticated: true,
    existingReflection: null, onClose: vi.fn(), onSaved: vi.fn(),
} as const;

it("keeps unsaved edits in their account and revision, including across reopen", () => {
    sessionStorage.setItem("netflux_reflection_draft:v1:item", "legacy");
    const view = render(<ReflectionComposer {...props} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Private draft" } });
    view.rerender(<ReflectionComposer {...props} isOpen={false} />);
    view.rerender(<ReflectionComposer {...props} />);
    expect(screen.getByRole("textbox")).toHaveValue("Private draft");
    view.rerender(<ReflectionComposer {...props} contentRevision="changed" />);
    expect(screen.getByRole("textbox")).toHaveValue("");
    auth.user = { id: "b" };
    view.rerender(<ReflectionComposer {...props} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
    auth.user = null;
    view.rerender(<ReflectionComposer {...props} isAuthenticated={false} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
});

it("never copies saved reflection text into storage or a different account", () => {
    const saved = { user_id: "a", reflection_text: "Saved for A" } as import("@/hooks/useReflections").ReflectionWithContent;
    const view = render(<ReflectionComposer {...props} existingReflection={saved} isOpen={false} />);
    expect(sessionStorage.length).toBe(0);
    view.rerender(<ReflectionComposer {...props} existingReflection={saved} />);
    expect(screen.getByRole("textbox")).toHaveValue("Saved for A");
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(sessionStorage.length).toBe(0);
    auth.user = { id: "b" };
    view.rerender(<ReflectionComposer {...props} existingReflection={saved} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
});

it("requires an explicit guest handoff and consumes it once", () => {
    const key = "netflux_reflection_draft:v2:guest:item:original";
    sessionStorage.setItem(key, "Guest draft");
    const view = render(<ReflectionComposer {...props} returningFromSignIn />);
    expect(screen.getByRole("textbox")).toHaveValue("");
    view.unmount();
    sessionStorage.setItem("netflux_reflection_handoff", key);
    const resumed = render(<ReflectionComposer {...props} returningFromSignIn />);
    expect(screen.getByRole("textbox")).toHaveValue("Guest draft");
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem("netflux_reflection_handoff")).toBeNull();
    auth.user = { id: "b" };
    resumed.rerender(<ReflectionComposer {...props} returningFromSignIn />);
    expect(screen.getByRole("textbox")).toHaveValue("");
});
