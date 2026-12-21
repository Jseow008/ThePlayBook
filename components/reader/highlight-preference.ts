import { normalizeHighlightColor, type HighlightColor } from "@/lib/highlight-utils";
import { getStorageScope } from "@/lib/local-user-storage";

function key(owner?: string) {
    return "netflux:reader:highlight:" + getStorageScope(owner);
}

export function preferredHighlightColor(owner?: string): HighlightColor {
    try {
        return normalizeHighlightColor(localStorage.getItem(key(owner)));
    } catch {
        return "yellow";
    }
}

export function rememberHighlightColor(color: HighlightColor, owner?: string) {
    try {
        localStorage.setItem(key(owner), color);
    } catch {
        // A disabled storage preference must never turn a saved edit into an error.
    }
}
