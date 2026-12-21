import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { vi } from "vitest";
import { MobileNotesButton, NotesPositionControl, useNotesPosition } from "@/components/reader/MobileNotesButton";

const open = vi.fn();
function ReaderControls() {
    const { position, choose } = useNotesPosition();
    const ref = useRef<HTMLButtonElement>(null);
    return (
        <>
            {position !== "header" && (
                <MobileNotesButton
                    position={position}
                    choose={choose}
                    openerRef={ref}
                    isOpen={false}
                    onOpen={open}
                    count={5}
                    audioDocked={false}
                />
            )}
            <NotesPositionControl position={position} choose={choose} />
        </>
    );
}

const point = (clientX: number, clientY: number, pointerType = "touch") =>
    ({ clientX, clientY, pointerId: 1, pointerType, isPrimary: true, button: 0 });

function setup() {
    const view = render(<ReaderControls />);
    const button = screen.getByRole("button", { name: "Open notes drawer" });
    button.setPointerCapture = vi.fn();
    Object.defineProperties(button, { offsetWidth: { value: 48 }, offsetHeight: { value: 48 } });
    vi.spyOn(button.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(12, 68, 348, 648));
    return { ...view, button, picker: screen.getByRole("combobox", { name: "Notes button" }) };
}

beforeEach(() => {
    const saved = new Map<string, string>();
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => { saved.set(key, value); });
    vi.mocked(localStorage.getItem).mockImplementation(key => saved.get(key) ?? null);
});

afterEach(() => {
    vi.restoreAllMocks();
    open.mockClear();
    vi.mocked(localStorage.setItem).mockReset();
    vi.mocked(localStorage.getItem).mockReset();
});

it("opens on a tap with slight finger movement", () => {
    const { button, picker } = setup();
    fireEvent.pointerDown(button, point(336, 692));
    fireEvent.pointerUp(button, point(333, 691));
    fireEvent.click(button, { detail: 1 });
    expect(open).toHaveBeenCalledTimes(1);
    expect(picker).toHaveValue("right:100");
});

it("snaps to the nearest side, suppresses the drag click and restores the chosen height", () => {
    const { button, picker, unmount } = setup();
    fireEvent.pointerDown(button, point(336, 692));
    fireEvent.pointerMove(button, point(115, 452));
    fireEvent.pointerUp(button, point(115, 452));
    fireEvent.click(button, { detail: 1 });
    expect(open).not.toHaveBeenCalled();
    expect(picker).toHaveValue("left:60");
    unmount();
    expect(setup().picker).toHaveValue("left:60");
});

it("clamps a drag beyond the screen and keeps keyboard activation available", () => {
    const { button, picker } = setup();
    fireEvent.pointerDown(button, point(336, 692, "mouse"));
    fireEvent.pointerUp(button, point(-200, -100, "mouse"));
    expect(picker).toHaveValue("left:0");
    fireEvent.click(button, { detail: 0 });
    expect(open).toHaveBeenCalledOnce();
});

it("cancels a drag without losing the original position", () => {
    const { button, picker } = setup();
    fireEvent.pointerDown(button, point(336, 692));
    fireEvent.pointerMove(button, point(70, 89));
    fireEvent.pointerCancel(button, point(70, 89));
    expect(picker).toHaveValue("right:100");
    fireEvent.pointerDown(button, point(336, 692));
    fireEvent.pointerUp(button, point(336, 692));
    fireEvent.click(button, { detail: 1 });
    expect(open).toHaveBeenCalledOnce();
});

it("handles invalid placement and blocked persistence without hiding Notes", () => {
    localStorage.setItem("netflux:reader:notes-position:v1", "left:999");
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error("blocked"); });
    const { picker } = setup();
    expect(picker).toHaveValue("right:100");
    fireEvent.change(picker, { target: { value: "left:0" } });
    expect(picker).toHaveValue("left:0");
    expect(screen.getByRole("button", { name: "Open notes drawer" })).toBeVisible();
});
