"use client";

import { useRef, useEffect, useLayoutEffect, useState, useMemo, type CSSProperties, type FormEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useReliableChat as useChat } from "@/hooks/useReliableChat";
import { DefaultChatTransport, generateId, type UIMessage } from "ai";
import { useVerifiedChatSession, type ChatSessionVerification } from "@/hooks/useVerifiedChatSession";
import { useLibraryChatRecovery } from "@/hooks/useLibraryChatRecovery";
import { accountForChat, useInsights } from "@/hooks/useInsights";
import { sameSource, type Insight, type InsightSource } from "@/lib/ai-insights";
import { getMessageCitations } from "@/lib/evidence-citation";
import { SaveInsight, replyKey } from "@/components/ai/SaveInsight";
import { SavedReplies } from "@/components/ai/SavedReplies";
import { ChatResponseStatus } from "@/components/ai/ChatResponseStatus";
import { ChatSessionStatus } from "@/components/ai/ChatSessionStatus";
import { Bot, User, Send, Loader2, X, BotMessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { useChatAutoScroll } from "@/hooks/useChatAutoScroll";
import { ChatExportButton } from "@/components/chat/ChatExportButton";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useVisualViewportGeometry } from "@/hooks/useVisualViewportGeometry";
import type { ReaderTheme } from "@/hooks/useReaderSettings";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";

import { AskAIIcon } from "@/components/ui/AskAIIcon";
import type { ReaderPassage } from "./selection-utils";

interface AuthorChatProps {
    passage?: ReaderPassage | null;
    restoreFocusRef?: RefObject<HTMLElement | null>;
    contentRevision?: string | null;
    initialInsight?: Insight;
    contentId: string;
    authorName: string;
    chatSpeaker?: string | null;
    contentTitle: string;
    hasCompletedReading?: boolean;
    readerTheme?: ReaderTheme;
    onClose: () => void;
}

const FALLBACK_CHAT_ERROR = "Something went wrong. Please try asking again.";

const STARTER_PROMPTS = [
    "What's the core argument?",
    "What would a skeptic say?",
    "How can I apply this in real life?",
    "Which idea matters most?",
] as const;

const FOLLOW_UP_ACTIONS = [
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

function getDisplayErrorMessage(error: unknown): string {
    if (!(error instanceof Error) || !error.message) {
        return FALLBACK_CHAT_ERROR;
    }

    try {
        const parsed = JSON.parse(error.message) as {
            error?: {
                code?: string;
                message?: string;
            };
        };

        if (parsed.error?.code === "RATE_LIMITED") {
            return parsed.error.message ?? "You're sending messages too quickly. Please wait a moment and try again.";
        }

        if (parsed.error?.message) {
            return parsed.error.message;
        }
    } catch {
        // Non-JSON transport errors fall back below.
    }

    return FALLBACK_CHAT_ERROR;
}

function getMessageSpeaker(metadata: unknown): string | null | undefined {
    if (!metadata || typeof metadata !== "object" || !("authorChatSpeaker" in metadata)) return;
    const speaker = metadata.authorChatSpeaker;
    if (typeof speaker === "string" || speaker === null) return speaker;
}

const isGuest = (key: string) => key === "guest";

export function AuthorChat(props: AuthorChatProps) {
    const { ownerKey, verificationState, isCurrent, retryVerification } = useVerifiedChatSession({ retainUnverifiedOwner: true });
    if (!ownerKey && verificationState !== "signed-out") return createPortal(
        <div className={`fixed inset-0 ${OVERLAY_LAYER_CLASS.popover} grid place-items-center bg-background/95`}>
            <div><ChatSessionStatus state={verificationState} onRetry={retryVerification} initial/>
                <button type="button" className="app-focus min-h-11 text-sm" onClick={props.onClose}>Close chat</button>
            </div>
        </div>, document.body);
    const owner = ownerKey ?? "guest";
    const p = props.passage;
    const scope = owner + ":reader:" + JSON.stringify([props.contentId, props.contentRevision ?? null,
        p ? [p.segmentId, p.anchorStart, p.anchorEnd] : "author"]);
    return <ReaderConversation key={scope} {...props} storageKey={scope} owner={owner}
        isCurrent={ownerKey ? isCurrent : isGuest} verificationState={ownerKey ? verificationState : "verified"} retryVerification={retryVerification}/>;
}

function ReaderConversation({
    owner, storageKey, isCurrent, verificationState, retryVerification, initialInsight,
    passage,
    restoreFocusRef,
    contentId,
    authorName,
    chatSpeaker,
    contentTitle,
    hasCompletedReading = true,
    readerTheme = "dark",
    onClose,
}: AuthorChatProps & { owner: string; storageKey: string; isCurrent: (key: string) => boolean;
    verificationState: ChatSessionVerification; retryVerification: () => void }) {
    const blocked = verificationState !== "verified";
    const recovery = useLibraryChatRecovery(owner, isCurrent, storageKey);
    const pending = useRef<string | null>(null);
    const source: InsightSource = passage
        ? { kind: "passage", contentId, title: contentTitle, author: authorName, passage }
        : { kind: "author", contentId, title: contentTitle, author: authorName };
    const page = useInsights(accountForChat(owner), {
        content: contentId, kind: source.kind, segment: passage?.segmentId,
        start: passage?.anchorStart.toString(), end: passage?.anchorEnd.toString(),
    });
    const matching = page.rows.filter(row => sameSource(source, row.source));
    const reference = recovery.session.reference;
    const initialReply = initialInsight && sameSource(initialInsight.source, source) ? initialInsight : undefined;
    const [previewOpen, setPreviewOpen] = useState(() => !!initialReply && !reference);
    const showStarters = !blocked && !reference && !(previewOpen && !page.failed && (initialReply || matching.length));
    const transport = useMemo(
        () =>
            new DefaultChatTransport({
                api: "/api/chat/author",
                headers: { "x-evidence-protocol": "ui" },
                body: { contentId, authorName, contentTitle, ...(passage ? { passage } : {}) },
            }),
        [contentId, authorName, contentTitle, passage]
    );

    const [mounted, setMounted] = useState(false);
    const dialogRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const isReaderInteractionDesktop = useMediaQuery(VIEWPORT_QUERIES.readerInteractionDesktop);
    const hasCoarsePointer = useMediaQuery("(pointer: coarse)");
    const usesMobileInteraction = !isReaderInteractionDesktop || hasCoarsePointer;
    const { bottomInset, height: visualViewportHeight, offsetTop: visualViewportOffsetTop } = useVisualViewportGeometry();
    useEffect(() => setMounted(true), []);

    useOverlayInteractions({
        enabled: mounted,
        containerRef: dialogRef,
        initialFocusRef: usesMobileInteraction ? dialogRef : textareaRef,
        onEscape: onClose,
        restoreFocusRef,
        preventRestoreFocusScroll: Boolean(restoreFocusRef),
        isolateBackground: true,
        scrollLock: { freezePosition: true, lockDocumentElement: true },
    });

    const {
        messages, completedMessages, sendMessage, status, error: requestError, regenerate,
    } = useChat({
        transport, id: recovery.session.chatId, messages: recovery.session.messages,
        onError: reason => {
            if (pending.current) recovery.fail(pending.current, getDisplayErrorMessage(reason));
        },
        onFinish: result => {
            const question = result.messages.findLast(m => m.role === "user");
            if (!question || pending.current !== question.id) return;
            if (!result.isAbort && !result.isDisconnect && !result.isError && result.finishReason === "stop"
                && result.message.parts.some(part => part.type === "text" && part.text.trim())) {
                recovery.complete(question.id, result.messages);
            } else recovery.fail(question.id, FALLBACK_CHAT_ERROR);
        },
    });
    const error = requestError || recovery.session.failure;
    const displayErrorMessage = recovery.session.failure?.message ?? getDisplayErrorMessage(requestError);
    const input = recovery.session.draft;
    const setInput = recovery.changeDraft;

    // Recovered drafts can already be populated before the portal mounts.
    useLayoutEffect(() => {
        const textarea = textareaRef.current;
        if (!mounted || !textarea) return;
        const fitDraft = () => {
            textarea.style.height = "auto";
            textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
        };
        fitDraft();
        window.addEventListener("resize", fitDraft);
        return () => window.removeEventListener("resize", fitDraft);
    }, [input, mounted, usesMobileInteraction]);

    const isStreaming = status === "streaming" || status === "submitted";

    const choosePassagePrompt = (prompt: string) => {
        if (blocked || !isCurrent(owner)) return;
        if (input && input !== prompt && !window.confirm("Replace your unfinished question with this suggestion?")) return;
        setInput(prompt);
        textareaRef.current?.focus();
    };

    const startNewChat = () => {
        if (isStreaming || pending.current || !isCurrent(owner)) return;
        if (input && !window.confirm("Start a new chat and discard your unfinished question?")) return;
        setPreviewOpen(false);
        recovery.reset();
        textareaRef.current?.focus();
    };

    const sendPrompt = async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || isStreaming || pending.current || !isCurrent(owner)) return;
        const question: UIMessage = { id: generateId(), role: "user", parts: [{ type: "text", text: trimmed }] };
        pending.current = question.id;
        recovery.begin([...completedMessages, question], question.id, text);
        if (textareaRef.current && text === input) textareaRef.current.style.height = "auto";
        scrollToBottom();
        try {
            if (reference) await sendMessage(question, { body: { savedReplyId: reference.id } });
            else await sendMessage(question);
        } catch (reason) { recovery.fail(question.id, getDisplayErrorMessage(reason)); }
        finally { pending.current = null; }
    };

    const retry = async () => {
        const question = completedMessages.findLast(m => m.role === "user");
        if (isStreaming || pending.current || !question || !isCurrent(owner)) return;
        pending.current = question.id;
        recovery.begin(completedMessages, question.id);
        try {
            if (reference) await regenerate({ body: { savedReplyId: reference.id } });
            else await regenerate();
        } catch (reason) { recovery.fail(question.id, getDisplayErrorMessage(reason)); }
        finally { pending.current = null; }
    };

    const onSubmit = async (e?: FormEvent) => {
        e?.preventDefault();
        await sendPrompt(input);
    };

    const getMessageText = (m: (typeof messages)[number]): string => {
        const partsText = m.parts
            ?.filter((p): p is { type: "text"; text: string } =>
                p.type === "text" && typeof (p as { text?: unknown }).text === "string"
            )
            .map((p) => p.text)
            .join("") || "";

        if (partsText) return partsText;

        const maybeContent = (m as unknown as { content?: unknown }).content;
        return typeof maybeContent === "string" ? maybeContent : "";
    };

    const displayMessages = messages.map((m) => {
        return {
            id: m.id,
            role: m.role,
            content: getMessageText(m),
            citations: getMessageCitations(m),
            speaker: m.role === "assistant" ? getMessageSpeaker(m.metadata) : undefined,
        };
    });
    const lastDisplayMessage = displayMessages[displayMessages.length - 1];
    const {
        containerRef: messagesContainerRef,
        endRef: messagesEndRef,
        scrollToBottom,
    } = useChatAutoScroll<HTMLElement>({
        messageCount: displayMessages.length,
        lastMessageId: lastDisplayMessage?.id,
        lastMessageTextLength: lastDisplayMessage?.content.length ?? 0,
        status,
    });

    const latestAssistantMessageId = [...displayMessages]
        .reverse()
        .find((message) => message.role === "assistant")?.id;
    const isEmptyState = displayMessages.length === 0;
    const isPassageIntro = !!passage && isEmptyState && !reference;
    const compactChat = visualViewportHeight !== null && visualViewportHeight < 360;
    const compactPassage = !!passage && compactChat;
    const shortChat = compactChat && visualViewportHeight < 270;
    const currentSpeaker = displayMessages.findLast((message) => message.speaker !== undefined)?.speaker;
    const activeSpeaker = currentSpeaker === undefined ? chatSpeaker : currentSpeaker;
    const isSourceDiscussion = !!passage || activeSpeaker === null;
    const assistantName = passage ? "Ask AI" : activeSpeaker ?? (isSourceDiscussion ? "Source discussion" : authorName);
    const showReplySpeakers = displayMessages.some((message) => message.speaker !== undefined && message.speaker !== chatSpeaker);
    const chatTitle = passage ? "Ask AI about this passage" : isSourceDiscussion ? "Discuss this source" : `Chat with ${assistantName}`;

    if (!mounted) return null;

    return createPortal(
        <>
        {passage && <div aria-hidden="true" className="fixed inset-0 z-[99] bg-black/60" />}
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={isSourceDiscussion ? chatTitle : `${chatTitle} persona`}
            tabIndex={-1}
            data-testid="author-chat-dialog"
            className={cn(
                `reader-${readerTheme}`,
                `fixed inset-x-0 top-0 ${OVERLAY_LAYER_CLASS.popover} flex h-[100dvh] min-h-0 flex-col overflow-hidden overscroll-none bg-background/95 text-foreground backdrop-blur-md focus:outline-none animate-in fade-in duration-300 motion-reduce:animate-none motion-reduce:transition-none`,
                passage && "ph-no-capture top-auto bottom-0 left-auto w-full rounded-t-3xl border border-border bg-card shadow-2xl transition-opacity sm:max-w-md",
                compactChat && "reader-compact-chat",
                shortChat && "reader-short-chat",
                passage && (isPassageIntro ? "h-auto" : "h-[46rem]"),
                passage && (isPassageIntro && showStarters
                    ? "max-h-[min(34rem,var(--passage-viewport))]"
                    : "max-h-[var(--passage-viewport)]"),
            )}
            style={passage ? {
                // CSS tracks rotation before the next visualViewport resize event.
                "--passage-viewport": visualViewportHeight === null ? "100dvh" : `min(100dvh, ${visualViewportHeight}px)`,
                bottom: bottomInset,
            } as CSSProperties : visualViewportHeight === null
                ? undefined
                : {
                    height: `${visualViewportHeight}px`,
                    top: `${visualViewportOffsetTop}px`,
                }}
        >
            <header className="author-chat-header flex-shrink-0 border-b border-border/50 px-4 pb-2.5 pt-[max(0.75rem,var(--safe-area-top))] sm:px-6 sm:pb-3 sm:pt-3">
                <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className={cn("size-10 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10", compactPassage ? "hidden min-[360px]:flex" : "flex")}>
                            {passage ? <AskAIIcon className="size-5 text-selection-ink" aria-hidden="true" /> : <BotMessageSquare className="size-4 text-primary" />}
                        </div>
                        <div className="min-w-0">
                            <h2 className="truncate text-sm font-bold leading-tight text-foreground sm:text-base">{passage ? chatTitle : assistantName}</h2>
                            {!passage && <p className="truncate text-xs text-foreground/80">{contentTitle}</p>}
                            <p className="author-chat-persona-meta mt-0.5 truncate text-[0.7rem] leading-none text-muted-foreground sm:text-[0.65rem]">{passage ? "Selected passage only" : isSourceDiscussion ? "AI" : "Author Persona · AI"}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {!isEmptyState && (
                            <ChatExportButton
                                title={chatTitle}
                                assistantLabel={showReplySpeakers ? "Author Chat" : assistantName}
                                scopeSummary={passage ? `${contentTitle} · Selected passage` : contentTitle}
                                messages={showReplySpeakers ? displayMessages.map((message) => message.speaker === undefined ? message
                                    : { ...message, content: `${message.speaker ?? "Source discussion"}\n\n${message.content}` }) : displayMessages}
                                disabled={blocked || isStreaming || Boolean(error)}
                                variant="icon"
                            />
                        )}
                        <button
                            onClick={onClose}
                            className={cn(
                                "flex shrink-0 items-center justify-center rounded-xl bg-muted/60 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/55",
                                usesMobileInteraction ? "size-11" : "size-9",
                            )}
                            aria-label="Close chat"
                        >
                            <X className="size-4 text-muted-foreground" />
                        </button>
                    </div>
                </div>
            </header>

            <ChatResponseStatus scope="Reader" status={status}
                error={error ? displayErrorMessage : undefined} hasAnswer={!!latestAssistantMessageId}/>
            <main
                ref={messagesContainerRef}
                aria-label="Reader conversation"
                tabIndex={isEmptyState ? undefined : 0}
                className={cn(
                    "app-focus-inset min-h-0 overflow-y-auto overscroll-y-contain [overflow-anchor:none]",
                    isPassageIntro ? "flex-initial" : "flex-1",
                )}
            >
                <div className={cn(
                    "author-chat-main-content mx-auto flex w-full max-w-5xl flex-col px-4 pb-2 pt-4 sm:px-6",
                    !isPassageIntro && "sm:min-h-full sm:pb-3 sm:pt-6",
                )}>
                    <div className={passage ? "" : "sm:flex-1 sm:rounded-[28px] sm:border sm:border-border/50 sm:bg-card/35 sm:shadow-[0_0_0_1px_rgba(255,255,255,0.02)] sm:backdrop-blur-sm"}>
                        <div className={passage ? "" : "mx-auto w-full max-w-4xl sm:px-6 sm:py-7"}>
                            <div className={isPassageIntro ? "space-y-4" : "space-y-5"}>
                                {passage && (
                                    <blockquote className="ph-no-capture max-h-[26dvh] overflow-auto border-l-2 border-selection-ink pl-4 font-serif text-base leading-relaxed wrap-anywhere">
                                        {passage.text}
                                    </blockquote>
                                )}
                                {owner !== "guest" && <SavedReplies page={page} rows={matching}
                                    selected={reference} hasMessages={!isEmptyState} busy={blocked || isStreaming}
                                    initial={initialReply} open={previewOpen} setOpen={setPreviewOpen}
                                    onUse={value => { recovery.selectReply(value); textareaRef.current?.focus(); }}/>}
                                {isPassageIntro && showStarters && !(shortChat && input) && (
                                    <section className={cn("grid gap-2", compactPassage && "grid-cols-2")}>
                                        {!compactPassage && <p className="mb-1 text-base font-semibold">What would you like to know?</p>}
                                        {[
                                            { prompt: "Explain this passage in simple terms.", label: "Explain this" },
                                            { prompt: "How could I apply this idea?", label: "Apply this" },
                                        ].map(({ prompt, label }) => (
                                            <button type="button" key={prompt}
                                                onClick={() => choosePassagePrompt(prompt)}
                                                className="app-focus min-h-11 rounded-xl border border-border bg-secondary/65 px-3 py-2 text-left text-sm hover:bg-secondary">
                                                {compactPassage ? label : prompt}
                                            </button>
                                        ))}
                                    </section>
                                )}
                                {isEmptyState && !passage && showStarters && (
                                    <section className="author-chat-intro rounded-2xl border border-primary/15 bg-gradient-to-br from-card via-card to-primary/5 px-4 py-4 shadow-sm sm:rounded-[24px] sm:px-6 sm:py-6">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-foreground sm:text-[0.95rem]">
                                                Explore the ideas
                                            </p>
                                            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
                                                {hasCompletedReading
                                                    ? "Test the book's arguments, challenge a point, or explore what matters most."
                                                    : "Clarify an idea, challenge an argument, or go deeper as you read."}
                                            </p>
                                            <div className="mt-5">
                                                <p className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
                                                    Try asking
                                                </p>
                                                <div className="grid gap-2.5 sm:flex sm:flex-wrap">
                                                    {STARTER_PROMPTS.map((prompt) => (
                                                        <button
                                                            key={prompt}
                                                            onClick={() => void sendPrompt(prompt)}
                                                            className="min-h-11 w-full rounded-2xl border border-border/70 bg-background/75 px-4 py-2.5 text-left text-sm text-foreground/85 transition-all hover:border-primary/35 hover:bg-primary/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/55 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:w-auto sm:rounded-full sm:px-3.5 sm:py-2 sm:text-center sm:text-xs"
                                                            disabled={isStreaming}
                                                        >
                                                            {prompt}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </section>
                                )}

                                {displayMessages.map((m, index) => {
                                    const showFollowUpActions = !blocked && !isStreaming && !error && m.role === "assistant" && m.id === latestAssistantMessageId;

                                    return (
                                        <div key={m.id} className="space-y-3">
                                            <div
                                                className={cn(
                                                    "flex w-full gap-3 motion-reduce:animate-none motion-reduce:transition-none",
                                                    m.role === "user"
                                                        ? "justify-end pr-1 animate-in fade-in slide-in-from-bottom-2 duration-300 sm:pr-2"
                                                        : "justify-start"
                                                )}
                                            >
                                                {m.role === "assistant" && (
                                                    <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20">
                                                        <Bot className="size-4 text-primary" />
                                                    </div>
                                                )}
                                                <div
                                                    className={cn(
                                                        "rounded-2xl shadow-sm",
                                                        m.role === "user"
                                                            ? "max-w-[80%] rounded-tr-sm bg-primary px-4 py-3.5 text-primary-foreground sm:max-w-[72%]"
                                                            : "max-w-[88%] rounded-tl-sm border border-border/40 bg-card/90 px-5 py-4 text-foreground sm:max-w-[78%]"
                                                    )}
                                                >
                                                    {showReplySpeakers && m.speaker !== undefined && (
                                                        <p className="mb-1 text-xs font-medium text-muted-foreground">{m.speaker ?? "Source discussion"}</p>
                                                    )}
                                                    <div
                                                        className={cn(
                                                            "prose prose-sm max-w-none",
                                                            m.role === "user"
                                                                ? "text-primary-foreground [&_*]:text-primary-foreground"
                                                                : "leading-7 text-[0.98rem] text-foreground/95 [&_p]:my-0 [&_p+p]:mt-4 sm:max-w-[70ch]"
                                                        )}
                                                    >
                                                        {m.role === "user" ? (
                                                            <p className="m-0 leading-relaxed text-[0.95rem]">{m.content}</p>
                                                        ) : (
                                                            <ReactMarkdown>{m.content}</ReactMarkdown>
                                                        )}
                                                    </div>
                                                </div>
                                                {m.role === "user" && (
                                                    <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                                                        <User className="size-4 text-secondary-foreground" />
                                                    </div>
                                                )}
                                            </div>

                                            {m.role === "assistant" && !blocked && completedMessages.some(row => row.id === m.id)
                                                && displayMessages[index - 1]?.role === "user" && (
                                                <SaveInsight ownerKey={owner} source={source} message={m} question={displayMessages[index - 1]}
                                                    known={matching.find(row => row.reply_key === replyKey(displayMessages[index - 1], m))}/>
                                            )}
                                            {showFollowUpActions && (
                                                <div className="ml-11 flex flex-wrap gap-2">
                                                    {FOLLOW_UP_ACTIONS.map((action) => (
                                                        <button
                                                            key={action.label}
                                                            onClick={() => passage ? choosePassagePrompt(action.prompt) : void sendPrompt(action.prompt)}
                                                            className="app-focus min-h-11 md:min-h-0 pointer-coarse:min-h-11 rounded-full border border-border/65 bg-background/80 px-3 py-1.5 text-[0.72rem] font-medium text-muted-foreground transition-all hover:border-primary/35 hover:bg-primary/5 hover:text-foreground"
                                                        >
                                                            {action.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {isStreaming && displayMessages[displayMessages.length - 1]?.role === "user" && (
                                    <div className="flex w-full gap-3 animate-in fade-in">
                                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20">
                                            <Bot className="size-4 text-primary" />
                                        </div>
                                        <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border/50 bg-card px-4 py-3.5">
                                            <Loader2 className="size-4 animate-spin text-muted-foreground" />
                                            <span className="text-sm font-medium text-muted-foreground">Thinking...</span>
                                        </div>
                                    </div>
                                )}

                                {error && (
                                    <div className="flex w-full gap-3 animate-in fade-in">
                                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-destructive/20">
                                            <Bot className="size-4 text-error-ink" />
                                        </div>
                                        <div className="rounded-2xl rounded-tl-sm border border-destructive/20 bg-destructive/10 px-4 py-3.5">
                                            <p className="text-sm font-medium text-error-ink">
                                                {displayErrorMessage}
                                            </p>
                                            <button type="button" onClick={() => void retry()} className="app-focus min-h-11 text-sm font-medium underline underline-offset-4" disabled={blocked || isStreaming}>Try again</button>
                                        </div>
                                    </div>
                                )}

                                {!isPassageIntro && <div ref={messagesEndRef} />}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <div className="author-chat-composer-shell flex-shrink-0 bg-gradient-to-b from-transparent via-background/90 to-background/95 px-4 pt-2 safe-area-pb-lg sm:px-6">
                <div className="mx-auto w-full max-w-5xl">
                    <div className="mx-auto w-full max-w-4xl rounded-[24px] border border-border/45 bg-card/30 px-3 pt-3 pb-2 shadow-[0_-1px_0_rgba(255,255,255,0.02)] backdrop-blur-sm">
                        {blocked && <ChatSessionStatus state={verificationState} onRetry={retryVerification}/>}
                        {(!isEmptyState || reference || input) && <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>{recovery.durable ? "This tab only" : "Session storage unavailable"}</span>
                            <button type="button" disabled={isStreaming || blocked} className="app-focus touch-target-44 min-h-9 text-selection-ink"
                                onClick={startNewChat}>New chat</button>
                        </div>}
                        <form
                            onSubmit={onSubmit}
                            className="relative flex items-end gap-2 overflow-hidden rounded-2xl border app-composer app-field bg-card shadow-sm transition-colors"
                        >
                            <textarea
                                ref={textareaRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder={passage ? "Ask about this passage" : "Ask a question…"}
                                className={cn(
                                    "max-h-40 w-full flex-1 resize-none overflow-y-auto bg-transparent px-4 py-3.5 outline-none placeholder:text-muted-foreground/70",
                                    usesMobileInteraction ? "min-h-14 text-base" : "min-h-[52px] text-[0.95rem]",
                                )}
                                rows={1}
                                onKeyDown={(e) => {
                                    if (!passage && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                        e.preventDefault();
                                        void onSubmit();
                                    }
                                }}
                                aria-label={passage ? "Ask about this passage" : isSourceDiscussion ? "Ask a question about this source" : `Ask ${assistantName} a question`}
                            />
                            <div className="mb-2 mr-2">
                                <button
                                    type="submit"
                                    disabled={!input.trim() || isStreaming || blocked}
                                    className={cn(
                                        "flex items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-50",
                                        usesMobileInteraction ? "size-11" : "size-10",
                                    )}
                                    aria-label={passage ? "Send" : "Send message"}
                                >
                                    {isStreaming ? (
                                        <Loader2 className="size-4 animate-spin" />
                                    ) : (
                                        <Send className="size-4 ml-0.5" />
                                    )}
                                </button>
                            </div>
                        </form>
                        <p className="author-chat-disclaimer mt-2 text-center text-xs text-muted-foreground/70 sm:text-[0.6rem] sm:text-muted-foreground sm:opacity-50">
                            {passage ? "AI can make mistakes. Check the passage." : "AI persona · Responses are generated, not from the actual author"}
                        </p>
                    </div>
                </div>
            </div>
        </div>
        </>,
        document.body
    );
}
