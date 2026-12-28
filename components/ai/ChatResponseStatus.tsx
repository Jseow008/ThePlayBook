interface ChatResponseStatusProps {
    scope: "Library" | "Reader" | "Notes";
    status: string;
    error?: string;
    hasAnswer: boolean;
}

const pending = {
    Library: "Reading your library…",
    Reader: "Preparing your response…",
    Notes: "Searching your saved notes…",
};

export function requestProgress(scope: ChatResponseStatusProps["scope"], status: string) {
    return status === "streaming" ? "Receiving your response…" : pending[scope];
}

// Keep one live region mounted. Only announce transitions, never streamed answer text.
export function ChatResponseStatus({ scope, status, error, hasAnswer }: ChatResponseStatusProps) {
    const message = status === "submitted" || status === "streaming" ? requestProgress(scope, status)
        : error ? "Request failed. " + error
        : hasAnswer ? "Response ready. Review it in the " + scope + " conversation." : "";
    return <p role="status" aria-label={scope + " response status"} aria-live="polite" aria-atomic="true" className="sr-only">
        {message}
    </p>;
}
