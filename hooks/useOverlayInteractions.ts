"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "textarea:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
].join(",");

// Mutated only from client effects so nested overlays can route keyboard events.
const overlayStack: symbol[] = [];

function pushOverlay(token: symbol) {
    if (!overlayStack.includes(token)) {
        overlayStack.push(token);
    }
}

function removeOverlay(token: symbol) {
    const index = overlayStack.indexOf(token);
    if (index >= 0) {
        overlayStack.splice(index, 1);
    }
}

function isTopOverlay(token: symbol) {
    return overlayStack[overlayStack.length - 1] === token;
}

function isHTMLElement(value: Element | null): value is HTMLElement {
    return value instanceof HTMLElement;
}

export function getOverlayFocusableElements(container: HTMLElement | null) {
    if (!container) {
        return [];
    }

    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => {
            if (element.matches(":disabled, input[type=hidden]") ||
                (element.hasAttribute("tabindex") && element.tabIndex < 0) ||
                element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;

            // A responsive wrapper can hide an otherwise visible first or last button.
            if (element.checkVisibility) return element.checkVisibility({ visibilityProperty: true });
            if (window.getComputedStyle(element).visibility !== "visible") return false;
            for (let node: HTMLElement | null = element; node; node = node.parentElement) {
                if (window.getComputedStyle(node).display === "none") return false;
                if (node === container) break;
            }
            return true;
        });
}

interface OverlayScrollLockOptions {
    freezePosition?: boolean;
    lockDocumentElement?: boolean;
}

interface UseOverlayInteractionsOptions {
    enabled: boolean;
    containerRef: RefObject<HTMLElement | null>;
    onEscape?: () => void;
    initialFocusRef?: RefObject<HTMLElement | null>;
    preventInitialFocusScroll?: boolean;
    preventRestoreFocusScroll?: boolean;
    restoreFocusRef?: RefObject<HTMLElement | null>;
    trapFocus?: boolean;
    restoreFocus?: boolean;
    isolateBackground?: boolean;
    scrollLock?: boolean | OverlayScrollLockOptions;
}

export function useOverlayInteractions({
    enabled,
    containerRef,
    onEscape,
    initialFocusRef,
    preventInitialFocusScroll = false,
    preventRestoreFocusScroll = false,
    restoreFocusRef,
    trapFocus = true,
    restoreFocus = true,
    isolateBackground = false,
    scrollLock = false,
}: UseOverlayInteractionsOptions) {
    const tokenRef = useRef(Symbol("overlay-interactions"));
    const previousActiveElementRef = useRef<HTMLElement | null>(null);
    const onEscapeRef = useRef(onEscape);

    useEffect(() => {
        onEscapeRef.current = onEscape;
    }, [onEscape]);

    const shouldLockScroll = Boolean(scrollLock);
    const freezePosition = typeof scrollLock === "object"
        ? scrollLock.freezePosition ?? false
        : false;
    const lockDocumentElement = typeof scrollLock === "object"
        ? scrollLock.lockDocumentElement ?? false
        : false;
    useBodyScrollLock(enabled && shouldLockScroll, { freezePosition, lockDocumentElement });

    useEffect(() => {
        if (!enabled || !isolateBackground) {
            return;
        }

        const container = containerRef.current;
        if (!container) {
            return;
        }

        const backgroundElements = Array.from(document.body.children)
            .filter((element): element is HTMLElement =>
                element instanceof HTMLElement
                && element !== container
                && !element.contains(container)
            )
            .map((element) => ({
                element,
                ariaHidden: element.getAttribute("aria-hidden"),
                inert: element.inert,
                pointerEvents: element.style.pointerEvents,
            }));

        for (const { element } of backgroundElements) {
            element.inert = true;
            element.setAttribute("aria-hidden", "true");
            element.style.pointerEvents = "none";
        }

        return () => {
            for (const { element, ariaHidden, inert, pointerEvents } of backgroundElements) {
                element.inert = inert;
                element.style.pointerEvents = pointerEvents;

                if (ariaHidden === null) {
                    element.removeAttribute("aria-hidden");
                } else {
                    element.setAttribute("aria-hidden", ariaHidden);
                }
            }
        };
    }, [containerRef, enabled, isolateBackground]);

    useEffect(() => {
        const token = tokenRef.current;

        if (!enabled) {
            removeOverlay(token);
            return;
        }

        pushOverlay(token);
        const activeElement = document.activeElement;
        previousActiveElementRef.current = isHTMLElement(activeElement) ? activeElement : null;
        const getOpener = () => restoreFocusRef?.current;
        const restoreFocusElement = getOpener();

        const focusFrame = window.requestAnimationFrame(() => {
            if (!isTopOverlay(token)) {
                return;
            }

            const container = containerRef.current;
            // A keyboard or pointer interaction may have already moved focus
            // into the overlay while this frame was waiting to run.
            if (document.activeElement !== activeElement && container?.contains(document.activeElement)) return;
            const focusTarget =
                initialFocusRef?.current
                ?? getOverlayFocusableElements(container)[0]
                ?? container;

            focusTarget?.focus(preventInitialFocusScroll ? { preventScroll: true } : undefined);
        });

        return () => {
            window.cancelAnimationFrame(focusFrame);
            removeOverlay(token);

            if (!restoreFocus) {
                return;
            }

            // A responsive layout may remount the opener in another container.
            const restoreTarget = restoreFocusElement?.isConnected
                ? restoreFocusElement
                : getOpener() ?? previousActiveElementRef.current;
            if (restoreTarget?.isConnected) {
                window.requestAnimationFrame(() => restoreTarget.focus(preventRestoreFocusScroll ? { preventScroll: true } : undefined));
            }
        };
    }, [containerRef, enabled, initialFocusRef, preventInitialFocusScroll, preventRestoreFocusScroll, restoreFocus, restoreFocusRef]);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const token = tokenRef.current;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (!isTopOverlay(token)) {
                return;
            }

            if (event.key === "Escape" && onEscapeRef.current) {
                event.preventDefault();
                onEscapeRef.current();
                return;
            }

            if (!trapFocus || event.key !== "Tab") {
                return;
            }

            const container = containerRef.current;
            const focusableElements = getOverlayFocusableElements(container);

            if (focusableElements.length === 0) {
                event.preventDefault();
                container?.focus();
                return;
            }

            const first = focusableElements[0];
            const last = focusableElements[focusableElements.length - 1];
            const activeElement = document.activeElement;

            if (!activeElement || activeElement === container || !container?.contains(activeElement)) {
                event.preventDefault();
                (event.shiftKey ? last : first)?.focus();
                return;
            }

            if (event.shiftKey && activeElement === first) {
                event.preventDefault();
                last?.focus();
                return;
            }

            if (!event.shiftKey && activeElement === last) {
                event.preventDefault();
                first?.focus();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [containerRef, enabled, trapFocus]);
}
