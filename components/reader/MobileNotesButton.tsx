"use client";

import { useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { StickyNote } from "lucide-react";
import { useVisualViewportGeometry } from "@/hooks/useVisualViewportGeometry";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";
import { cn } from "@/lib/utils";

type Edge = "left" | "right";
type FloatingPosition = { side: Edge; top: number };
export type NotesPosition = FloatingPosition | "header";

const STORAGE_KEY = "netflux:reader:notes-position:v1";
const DEFAULT_POSITION: FloatingPosition = { side: "right", top: 100 };
const DRAG_THRESHOLD = 6;

// Percentages of the available travel, so rotation and audio keep the same preference.
function encode(position: NotesPosition) {
    return position === "header" ? position : `${position.side}:${position.top}`;
}

function decode(value: string | null): NotesPosition {
    if (value === "header") return value;
    const match = /^(left|right):(\d{1,3})$/.exec(value ?? "");
    if (!match || Number(match[2]) > 100) return DEFAULT_POSITION;
    return { side: match[1] === "left" ? "left" : "right", top: Number(match[2]) };
}

export function useNotesPosition() {
    const [position, setPosition] = useState<NotesPosition>(() => {
        try {
            return decode(window.localStorage.getItem(STORAGE_KEY));
        } catch {
            return DEFAULT_POSITION;
        }
    });

    function choose(next: NotesPosition) {
        setPosition(next);
        try {
            window.localStorage.setItem(STORAGE_KEY, encode(next));
        } catch {
            // Storage can be disabled. Keep the selection for this reader session.
        }
    }
    return { position, choose };
}

type PlacementProps = {
    position: NotesPosition;
    choose: (next: NotesPosition) => void;
};

export function NotesPositionControl({ position, choose }: PlacementProps) {
    const custom = position !== "header" && ![0, 50, 100].includes(position.top);
    return (
        <label className="safe-area-pb-sm flex shrink-0 items-center justify-between gap-3 border-t app-divider px-5 pt-3 text-sm">
            <span className="font-medium">Notes button</span>
            <select
                className="app-field app-focus min-h-11 min-w-0 rounded-lg border bg-card px-2 text-sm"
                value={encode(position)}
                onChange={event => choose(decode(event.target.value))}
            >
                {custom && <option value={encode(position)}>Custom {position.side}</option>}
                <option value="right:100">Bottom right</option>
                <option value="left:100">Bottom left</option>
                <option value="right:50">Middle right</option>
                <option value="left:50">Middle left</option>
                <option value="right:0">Top right</option>
                <option value="left:0">Top left</option>
                <option value="header">In header</option>
            </select>
        </label>
    );
}

type Gesture = {
    id: number;
    x: number;
    y: number;
    width: number;
    height: number;
    moved: boolean;
};

function percentage(start: number, delta: number, range: number) {
    return range <= 0 ? start : Math.max(0, Math.min(100, start + 100 * delta / range));
}

export function MobileNotesButton({
    position, choose, openerRef, count, isOpen, onOpen, audioDocked,
}: PlacementProps & {
    position: FloatingPosition;
    openerRef: RefObject<HTMLButtonElement | null>;
    count: number;
    isOpen: boolean;
    onOpen: () => void;
    audioDocked: boolean;
}) {
    const { bottomInset } = useVisualViewportGeometry();
    const gesture = useRef<Gesture | null>(null);
    const suppressClick = useRef(false);
    const [preview, setPreview] = useState<{ left: number; top: number } | null>(null);
    const left = position.side === "left" ? 0 : 100;

    function begin(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0 || gesture.current) return;
        const button = event.currentTarget;
        const bounds = button.parentElement?.getBoundingClientRect();
        if (!bounds) return;
        button.setPointerCapture(event.pointerId);
        suppressClick.current = false;
        gesture.current = {
            id: event.pointerId, x: event.clientX, y: event.clientY,
            width: bounds.width - button.offsetWidth, height: bounds.height - button.offsetHeight,
            moved: false,
        };
    }

    function move(event: PointerEvent<HTMLButtonElement>, release = false) {
        const drag = gesture.current;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (Math.hypot(dx, dy) >= DRAG_THRESHOLD) drag.moved = true;
        if (release) gesture.current = null;
        if (!drag.moved) return;

        const x = percentage(left, dx, drag.width);
        const y = percentage(position.top, dy, drag.height);
        if (release) {
            suppressClick.current = true;
            setPreview(null);
            choose({ side: x < 50 ? "left" : "right", top: Math.round(y) });
        } else {
            setPreview({ left: x, top: y });
        }
    }

    function cancel(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current?.id !== event.pointerId) return;
        gesture.current = null;
        setPreview(null);
    }

    return (
        <div
            className={cn("app-shell notes-drawer-motion-anchor notes-button-bounds pointer-events-none fixed", OVERLAY_LAYER_CLASS.readerNotes)}
            data-audio-docked={audioDocked}
            style={{ "--notes-viewport-bottom": `${bottomInset}px` } as CSSProperties}
        >
            <button
                ref={openerRef}
                type="button"
                aria-label="Open notes drawer"
                aria-expanded={isOpen}
                title="Tap for notes or drag to move"
                className={cn(
                    "notes-drawer-motion-opener app-focus pointer-events-auto absolute flex size-12 touch-none select-none items-center justify-center rounded-full text-primary-foreground",
                    preview ? "cursor-grabbing transition-none" : "cursor-grab transition-[left] duration-150 motion-reduce:transition-none"
                )}
                style={{
                    left: `calc((100% - 3rem) * ${(preview?.left ?? left) / 100})`,
                    top: `calc((100% - 3rem) * ${(preview?.top ?? position.top) / 100})`,
                }}
                onPointerDown={begin}
                onPointerMove={event => move(event)}
                onPointerUp={event => move(event, true)}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
                onClick={event => {
                    if (event.detail === 0 || !suppressClick.current) onOpen();
                    suppressClick.current = false;
                }}
            >
                <span className={cn(
                    "pointer-events-none relative grid size-12 place-items-center rounded-full bg-primary shadow-lg",
                    !preview && "max-[800px]:size-[2.125rem]",
                    !preview && (position.side === "left" ? "max-[800px]:mr-auto max-[800px]:ml-px" : "max-[800px]:ml-auto max-[800px]:mr-px")
                )}>
                    <StickyNote className="size-[1.375rem]" />
                    {count > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground shadow-sm max-[800px]:right-0 max-[800px]:-top-2 max-[800px]:h-4 max-[800px]:min-w-4 max-[800px]:text-[10px]">
                            {count > 99 ? "99+" : count}
                        </span>
                    )}
                </span>
            </button>
        </div>
    );
}
