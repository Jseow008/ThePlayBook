import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { vi } from "vitest";
import { getOverlayFocusableElements, useOverlayInteractions } from "@/hooks/useOverlayInteractions";

function TestOverlay({
    label,
    open,
    onEscape,
    restoreFocusRef,
    scrollLock = false,
    isolateBackground = false,
    preventInitialFocusScroll = false,
}: {
    label: string;
    open: boolean;
    onEscape: () => void;
    restoreFocusRef?: RefObject<HTMLElement | null>;
    scrollLock?: boolean;
    isolateBackground?: boolean;
    preventInitialFocusScroll?: boolean;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const firstButtonRef = useRef<HTMLButtonElement>(null);

    useOverlayInteractions({
        enabled: open,
        containerRef,
        initialFocusRef: firstButtonRef,
        preventInitialFocusScroll,
        restoreFocusRef,
        onEscape,
        isolateBackground,
        scrollLock,
    });

    if (!open) {
        return null;
    }

    return createPortal(
        <div ref={containerRef} role="dialog" aria-label={label} tabIndex={-1}>
            <button ref={firstButtonRef}>First {label}</button>
            <button>Last {label}</button>
        </div>,
        document.body,
    );
}

describe("useOverlayInteractions", () => {
    beforeEach(() => {
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
    });

    afterEach(() => {
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
    });

    it("skips non-tabbable controls and hidden or inert subtrees at either end of a focus trap", () => {
        const { container } = render(<div>
            <button tabIndex={-1}>Programmatic</button>
            <input type="hidden"/>
            <div hidden><button>Collapsed</button></div>
            <div style={{ display: "none" }}><button>Other layout</button></div>
            <button>First</button>
            <fieldset disabled><button>Not active</button></fieldset>
            <a href="/notes">Last</a>
            <div inert><button>Background</button></div>
            <div aria-hidden="true"><button>Hidden from assistive technology</button></div>
        </div>);
        expect(getOverlayFocusableElements(container).map(el => el.textContent)).toEqual(["First", "Last"]);
    });

    it("wraps backwards from a dialog that initially receives focus itself", async () => {
        render(<TestOverlay label="Mobile" open onEscape={vi.fn()}/>);
        await waitFor(() => expect(screen.getByText("First Mobile")).toHaveFocus());
        screen.getByRole("dialog").focus();
        fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
        expect(screen.getByText("Last Mobile")).toHaveFocus();
    });

    it("focuses the initial target and wraps tab navigation inside the overlay", async () => {
        render(<TestOverlay label="Modal" open onEscape={vi.fn()} />);

        const first = await screen.findByRole("button", { name: "First Modal" });
        const last = screen.getByRole("button", { name: "Last Modal" });

        await waitFor(() => expect(first).toHaveFocus());

        last.focus();
        fireEvent.keyDown(document, { key: "Tab" });
        expect(first).toHaveFocus();

        fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
        expect(last).toHaveFocus();
    });

    it("does not steal focus from a control used before the first animation frame", () => {
        let runFrame!: FrameRequestCallback;
        const frame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
            runFrame = callback;
            return 1;
        });
        try {
            render(<TestOverlay label="Notes" open onEscape={vi.fn()} />);
            const action = screen.getByRole("button", { name: "Last Notes" });
            action.focus();
            runFrame(16);
            expect(action).toHaveFocus();
        } finally {
            frame.mockRestore();
        }
    });

    it("can focus the initial target without scrolling the page", async () => {
        const focusSpy = vi.spyOn(HTMLElement.prototype, "focus");

        render(<TestOverlay label="No scroll" open onEscape={vi.fn()} preventInitialFocusScroll />);

        await screen.findByRole("button", { name: "First No scroll" });
        await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        });

        focusSpy.mockRestore();
    });

    it("returns focus to the replacement opener when changing layout with the panel open", async () => {
        function ResponsivePanel({ mobile, open }: { mobile: boolean; open: boolean }) {
            const opener = useRef<HTMLButtonElement>(null);
            return (
                <>
                    <button key={String(mobile)} ref={opener}>{mobile ? "Header" : "Desktop"}</button>
                    <TestOverlay label="Notes" open={open} onEscape={vi.fn()} restoreFocusRef={opener} />
                </>
            );
        }

        const { rerender } = render(<ResponsivePanel mobile open />);
        await waitFor(() => expect(screen.getByText("First Notes")).toHaveFocus());
        rerender(<ResponsivePanel mobile={false} open />);
        expect(screen.getByText("First Notes")).toHaveFocus();
        rerender(<ResponsivePanel mobile={false} open={false} />);
        await waitFor(() => expect(screen.getByText("Desktop")).toHaveFocus());
    });

    it("routes Escape only to the top overlay", async () => {
        const onOuterEscape = vi.fn();
        const onInnerEscape = vi.fn();

        const { rerender } = render(
            <>
                <TestOverlay label="Outer" open onEscape={onOuterEscape} />
                <TestOverlay label="Inner" open onEscape={onInnerEscape} />
            </>
        );

        await screen.findByRole("dialog", { name: "Inner" });
        fireEvent.keyDown(document, { key: "Escape" });

        expect(onInnerEscape).toHaveBeenCalledTimes(1);
        expect(onOuterEscape).not.toHaveBeenCalled();

        rerender(
            <>
                <TestOverlay label="Outer" open onEscape={onOuterEscape} />
                <TestOverlay label="Inner" open={false} onEscape={onInnerEscape} />
            </>
        );

        fireEvent.keyDown(document, { key: "Escape" });
        expect(onOuterEscape).toHaveBeenCalledTimes(1);
    });

    it("locks scroll and restores focus after close", async () => {
        function Harness() {
            const openerRef = useRef<HTMLButtonElement>(null);
            const [open, setOpen] = useState(false);

            return (
                <>
                    <button ref={openerRef} onClick={() => setOpen(true)}>
                        Open modal
                    </button>
                    <TestOverlay
                        label="Restoring"
                        open={open}
                        onEscape={() => setOpen(false)}
                        restoreFocusRef={openerRef}
                        scrollLock
                    />
                </>
            );
        }

        render(<Harness />);

        const opener = screen.getByRole("button", { name: "Open modal" });
        opener.focus();
        fireEvent.click(opener);

        await screen.findByRole("dialog", { name: "Restoring" });
        expect(document.body.style.overflow).toBe("hidden");

        fireEvent.keyDown(document, { key: "Escape" });

        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Restoring" })).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());
        expect(document.body.style.overflow).toBe("");
    });

    it("makes background siblings inert and restores their interaction state", async () => {
        function Harness() {
            const [open, setOpen] = useState(false);

            return (
                <>
                    <button onClick={() => setOpen(true)}>Open isolated modal</button>
                    <TestOverlay
                        label="Isolated"
                        open={open}
                        onEscape={() => setOpen(false)}
                        isolateBackground
                    />
                </>
            );
        }

        const { container } = render(<Harness />);
        const opener = screen.getByRole("button", { name: "Open isolated modal" });
        const initialInert = container.inert;

        fireEvent.click(opener);
        await screen.findByRole("dialog", { name: "Isolated" });

        expect(container).toHaveAttribute("aria-hidden", "true");
        expect(container.inert).toBe(true);
        expect(container.style.pointerEvents).toBe("none");

        fireEvent.keyDown(document, { key: "Escape" });

        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Isolated" })).not.toBeInTheDocument());
        expect(container).not.toHaveAttribute("aria-hidden");
        expect(container.inert).toBe(initialInert);
        expect(container.style.pointerEvents).toBe("");
    });
});
