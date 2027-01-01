/** The server recognises exactly the same actions the reader offers. */
export const CORE_ARGUMENT = "What's the core argument?";
export const STARTER_PROMPTS = [
    CORE_ARGUMENT,
    "What would a skeptic say?",
    "How can I apply this in real life?",
    "Which idea matters most?",
] as const;

export const FOLLOW_UP_ACTIONS = [
    {
        label: "Go deeper",
        prompt: "Go deeper on your last point and explain why it matters.",
    },
    {
        label: "Give me an example",
        prompt: "Give me a concrete real-world example of your last point.",
    },
    {
        label: "What's the counterargument?",
        prompt: "What's the strongest counterargument to your last point?",
    },
] as const;

export function authorTurnToken(metadata: unknown): string | undefined {
    if (!metadata || typeof metadata !== "object" || !("authorChatTurn" in metadata)) return;
    const token = metadata.authorChatTurn;
    return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}
