import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";

function menuItems(menu: HTMLElement) {
    return Array.from(menu.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled):not([aria-disabled="true"])'
    ));
}

function focusMenuEdge(menu: HTMLElement | null, last = false) {
    if (!menu) return;
    menuItems(menu).at(last ? -1 : 0)?.focus({ preventScroll: true });
}

/** Keep arrow keys inside the menu. Tab and Escape belong to the owning overlay. */
export function navigateMenu(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = menuItems(event.currentTarget);
    if (!items.length) return;
    event.preventDefault();
    event.stopPropagation();
    const current = items.indexOf(event.target as HTMLElement);
    switch (event.key) {
        case "Home": items[0].focus(); break;
        case "End": items.at(-1)?.focus(); break;
        case "ArrowUp": items[current <= 0 ? items.length - 1 : current - 1].focus(); break;
        case "ArrowDown": items[(current + 1) % items.length].focus(); break;
    }
}

/** For inline menus only. Portaled sheets already manage focus through useOverlayInteractions. */
export function useInlineMenu() {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const focusLast = useRef(false);

    useEffect(() => {
        if (!isOpen) return;
        focusMenuEdge(wrapperRef.current, focusLast.current);
        focusLast.current = false;

        function dismissOutside(event: PointerEvent) {
            if (!wrapperRef.current?.contains(event.target as Node)) setIsOpen(false);
        }

        function dismissEscape(event: globalThis.KeyboardEvent) {
            if (event.key !== "Escape" || event.defaultPrevented) return;
            setIsOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        }

        document.addEventListener("pointerdown", dismissOutside);
        document.addEventListener("keydown", dismissEscape);
        return () => {
            document.removeEventListener("pointerdown", dismissOutside);
            document.removeEventListener("keydown", dismissEscape);
        };
    }, [isOpen]);

    function onBlur(event: FocusEvent<HTMLElement>) {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
    }

    function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const last = event.key === "ArrowUp";
        if (isOpen) {
            focusMenuEdge(wrapperRef.current, last);
        } else {
            focusLast.current = last;
            setIsOpen(true);
        }
    }

    return { isOpen, setIsOpen, wrapperRef, triggerRef, onBlur, onTriggerKeyDown };
}
