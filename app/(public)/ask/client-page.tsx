"use client";

import { SaveInsight, useSavedReplies } from "@/components/ai/SaveInsight";
import { InsightFollowUp } from "@/components/ai/InsightFollowUp";
import { EvidenceCitations } from "@/components/evidence/EvidenceCitations";
import { getMessageCitations, isExactQuotation, type CitationLink } from "@/lib/evidence-citation";
import { useMemo, useRef, useEffect, type FormEvent } from "react";
import { useReliableChat as useChat } from "@/hooks/useReliableChat";
import { DefaultChatTransport, generateId, type UIMessage } from "ai";
import { Bot, User, Send, Loader2, ArrowLeft } from "lucide-react";
import { BooksIcon, NotebookIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useChatAutoScroll } from "@/hooks/useChatAutoScroll";
import { useVisualViewportGeometry } from "@/hooks/useVisualViewportGeometry";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ChatExportButton } from "@/components/chat/ChatExportButton";
import type { HighlightsPage } from "@/hooks/useHighlights";
import { NotesAskPanel, type NotesChatScope } from "@/components/notes/NotesAskPanel";
import type { LibrarySnapshot } from "@/lib/server/library-snapshot";
import { createNotesChatScope, serializeNotesChatScope } from "@/lib/notes-chat-scope";
import { useVerifiedChatSession, type ChatSessionVerification } from "@/hooks/useVerifiedChatSession";
import { ChatResponseStatus } from "@/components/ai/ChatResponseStatus";
import { ChatSessionStatus } from "@/components/ai/ChatSessionStatus";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { useLibraryChatRecovery } from "@/hooks/useLibraryChatRecovery";
import { getLibraryFollowups, type LibraryFollowups } from "@/lib/library-followups";

const chatTransport = new DefaultChatTransport({ api: "/api/chat" });

const FALLBACK_CHAT_ERROR = "Something went wrong. Please try asking again.";

const STARTER_PROMPTS = [
    "What have I completed in my library?",
    "Which authors show up most in my saved items?",
    "Which saved item is most relevant to discipline, and why?",
    "What themes show up across my saved items?",
] as const;

const FOLLOW_UP_ACTIONS = [
    {
        label: "Which source says this?",
        prompt: "Which saved source most strongly supports your last answer? Cite the specific source from my library.",
    },
    {
        label: "Summarize the overlap",
        prompt: "Summarize the shared idea across the sources behind your last answer.",
    },
    {
        label: "Show me another perspective",
        prompt: "Show me a contrasting perspective from another saved source, if one exists.",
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

function getMessageText(message: {
    parts?: Array<{ type: string; text?: string }>;
    content?: unknown;
}): string {
    const partsText = message.parts
        ?.filter((part): part is { type: "text"; text: string } =>
            part.type === "text" && typeof part.text === "string"
        )
        .map((part) => part.text)
        .join("") || "";

    if (partsText) {
        return partsText;
    }

    return typeof message.content === "string" ? message.content : "";
}

function LibraryScopeOverview({ snapshot }: { snapshot: LibrarySnapshot }) {
    return (
        <section className="rounded-[20px] border border-border/55 bg-background/55 px-4 py-3 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.75)]">
            <div className="flex flex-wrap items-center gap-2">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Library scope
                </p>
                <span className="rounded-full border border-border/70 bg-card/60 px-2.5 py-1 text-[0.68rem] font-medium text-foreground/88">
                    {snapshot.totalItems} in library
                </span>
                <span className="rounded-full border border-border/60 bg-card/45 px-2.5 py-1 text-[0.68rem] text-foreground/85">
                    {snapshot.completedCount} completed
                </span>
                <span className="rounded-full border border-border/60 bg-card/45 px-2.5 py-1 text-[0.68rem] text-foreground/85">
                    {snapshot.inProgressCount} in progress
                </span>
                <span className="rounded-full border border-border/60 bg-card/45 px-2.5 py-1 text-[0.68rem] text-foreground/85">
                    {snapshot.savedButNotStartedCount} saved but not started
                </span>
            </div>
        </section>
    );
}

interface AskClientPageProps {
    returnTo?: string;
    scope?: "library" | "notes";
    initialNotesPage?: HighlightsPage;
    initialNotesScope?: NotesChatScope;
    initialLibrarySnapshot?: LibrarySnapshot;
    initialAccountId?: string;
}

export function AskClientPage(props: AskClientPageProps) {
    const { ownerKey, isCurrent, resolved, verificationState = "verified", retryVerification = () => {} } = useVerifiedChatSession({ retainUnverifiedOwner: true });
    if (!ownerKey) return <div className="p-4"><ChatSessionStatus state={verificationState === "verified" ? (resolved ? "signed-out" : "checking") : verificationState} onRetry={retryVerification} initial /></div>;
    const accountMatches = !props.initialAccountId || JSON.parse(ownerKey)[0] === props.initialAccountId;
    return <VerifiedAskClientPage key={ownerKey} {...props} initialLibrarySnapshot={accountMatches ? props.initialLibrarySnapshot : undefined} ownerKey={ownerKey} isCurrent={isCurrent}
        verificationState={verificationState} retryVerification={retryVerification} />;
}

function VerifiedAskClientPage({
    returnTo,
    scope = "library",
    initialNotesScope,
    initialLibrarySnapshot,
    ownerKey,
    isCurrent,
    verificationState,
    retryVerification,
}: AskClientPageProps & { ownerKey: string; isCurrent: (key: string) => boolean;
    verificationState: ChatSessionVerification; retryVerification: () => void }) {
    const blocked = verificationState !== "verified";
    const recovery = useLibraryChatRecovery(ownerKey, isCurrent);
    const pendingQuestion = useRef<string | null>(null);
    const activeChat = useRef(true);
    useEffect(() => { activeChat.current = true; return () => { activeChat.current = false; }; }, []);
    const {
        messages,
        completedMessages,
        sendMessage,
        status,
        error,
        regenerate,
    } = useChat({
        id: recovery.session.chatId,
        messages: recovery.session.messages,
        transport: chatTransport,
        onError: (failure) => {
            if (activeChat.current && pendingQuestion.current) recovery.fail(pendingQuestion.current, getDisplayErrorMessage(failure));
        },
        onFinish: (result) => {
            const question = result.messages.findLast(message => message.role === "user");
            if (!activeChat.current || !question || question.id !== pendingQuestion.current) return;
            if (!result.isAbort && !result.isDisconnect && !result.isError && result.finishReason === "stop"
                && result.message.parts.some(part => part.type === "text" && part.text.trim())) {
                recovery.complete(question.id, result.messages);
            } else recovery.fail(question.id, "The answer could not be completed. Please try again.");
        },
    });

    const notesFilters = useSearchParams()?.get("notesFilters") ?? null;
    const input = recovery.session.draft;
    const setInput = recovery.changeDraft;
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    // Full Ask layout follows lg app chrome behavior, not generic content desktop.
    const viewport = useVisualViewportGeometry();
    const isAskFullLayout = useMediaQuery(VIEWPORT_QUERIES.askFullLayout);
    const resolvedScope = scope;

    useEffect(() => {
        const textarea = textareaRef.current;
        if (textarea) {
            textarea.style.height = "auto";
            textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`;
        }
    }, [input]);

    const isStreaming = status === "streaming" || status === "submitted";
    const displayErrorMessage = error ? getDisplayErrorMessage(error)
        : recovery.session.failure?.message ?? FALLBACK_CHAT_ERROR;
    const hasError = Boolean(error || recovery.session.failure);

    const sendPrompt = async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || pendingQuestion.current || isStreaming || !isCurrent(ownerKey)) return;
        const question: UIMessage = { id: generateId(), role: "user", parts: [{ type: "text", text: trimmed }] };
        pendingQuestion.current = question.id;
        recovery.begin([...completedMessages, question], question.id, text);
        if (text === input && textareaRef.current) textareaRef.current.style.height = "auto";
        scrollToBottom();
        try { await sendMessage(question); }
        catch (failure) { if (activeChat.current) recovery.fail(question.id, getDisplayErrorMessage(failure)); }
        finally { if (pendingQuestion.current === question.id) pendingQuestion.current = null; }
    };

    const retry = async () => {
        if (pendingQuestion.current || isStreaming || !isCurrent(ownerKey)) return;
        const question = completedMessages.findLast(message => message.role === "user");
        if (!question) return;
        pendingQuestion.current = question.id;
        recovery.begin(completedMessages, question.id);
        try { await regenerate(); }
        catch (failure) { if (activeChat.current) recovery.fail(question.id, getDisplayErrorMessage(failure)); }
        finally { if (pendingQuestion.current === question.id) pendingQuestion.current = null; }
    };

    const onSubmit = async (e?: FormEvent) => {
        e?.preventDefault();
        await sendPrompt(input);
    };

    const startNewChat = () => {
        if (pendingQuestion.current || isStreaming || !isCurrent(ownerKey)) return;
        if (input && !window.confirm("Start a new chat and discard your unfinished question?")) return;
        recovery.reset();
    };

    const displayMessages: Array<{ id: string; role: string; content: string; citations: CitationLink[]; exactQuotation: boolean; followups: LibraryFollowups | null }> = messages
        .map((message) => ({
            id: message.id,
            role: message.role,
            citations: getMessageCitations(message),
            exactQuotation: isExactQuotation(message),
            followups: getLibraryFollowups(message),
            content: getMessageText(message as { parts?: Array<{ type: string; text?: string }>; content?: unknown }),
        }))
        .filter((message) => message.role === "user" || message.content.trim().length > 0);
    const findSaved = useSavedReplies(ownerKey, "library", !blocked && resolvedScope === "library" && completedMessages.some(turn => turn.role === "assistant"));
    const lastDisplayMessage = displayMessages[displayMessages.length - 1];
    const {
        containerRef: messagesContainerRef,
        endRef: messagesEndRef,
        scrollToBottom,
    } = useChatAutoScroll<HTMLDivElement>({
        messageCount: displayMessages.length,
        lastMessageId: lastDisplayMessage?.id,
        lastMessageTextLength: lastDisplayMessage?.content.length ?? 0,
        status,
        enabled: resolvedScope === "library",
    });

    const latestAssistantMessageId = [...displayMessages]
        .reverse()
        .find((message) => message.role === "assistant")?.id;
    const isEmptyState = displayMessages.length === 0;
    const backHref = returnTo || "/";
    const backLabel = returnTo ? "Back to notes" : "Back to home";

    const notesChatScope = useMemo<NotesChatScope>(() => initialNotesScope
        ?? createNotesChatScope({ version: 1, itemType: "all" }), [initialNotesScope]);

    const shouldPreserveNotesScope = Boolean(initialNotesScope) || resolvedScope === "notes";
    const serializedNotesScope = useMemo(
        () => shouldPreserveNotesScope ? serializeNotesChatScope(notesChatScope) : null,
        [notesChatScope, shouldPreserveNotesScope]
    );

    const mobileLibraryHref = useMemo(() => {
        const params = new URLSearchParams();
        if (returnTo) params.set("returnTo", returnTo);
        if (serializedNotesScope) params.set("notesScope", serializedNotesScope);
        if (notesFilters) params.set("notesFilters", notesFilters);
        return params.size > 0 ? `/ask?${params.toString()}` : "/ask";
    }, [returnTo, serializedNotesScope, notesFilters]);

    const mobileNotesHref = useMemo(() => {
        const params = new URLSearchParams();
        params.set("scope", "notes");
        if (returnTo) params.set("returnTo", returnTo);
        if (serializedNotesScope) params.set("notesScope", serializedNotesScope);
        if (notesFilters) params.set("notesFilters", notesFilters);
        return `/ask?${params.toString()}`;
    }, [returnTo, serializedNotesScope, notesFilters]);

    const showMobileAskNav = !isAskFullLayout;
    const isLibraryScope = resolvedScope === "library";
    const pageTitle = isLibraryScope ? "Ask My Library" : "Ask These Notes";
    const pageSubtitle = isLibraryScope
        ? "Answers grounded in your library, reading history, and saved content"
        : "Answers grounded in the notes currently in scope";
    const ScopeIcon = isLibraryScope ? BooksIcon : NotebookIcon;
    const libraryComposerLabel = initialLibrarySnapshot
        ? `${initialLibrarySnapshot.totalItems} in library`
        : "Ask My Library";
    const libraryComposerPlaceholder = initialLibrarySnapshot?.totalItems === 1
        ? "Ask about the item in your library..."
        : "Ask about the ideas in your library...";
    const renderLibraryExportButton = () => isLibraryScope && !isEmptyState ? (
        <ChatExportButton
            title="Ask My Library"
            assistantLabel="Ask My Library"
            scopeSummary={libraryComposerLabel}
            messages={displayMessages}
            disabled={blocked || isStreaming || hasError}
        />
    ) : null;
    const renderNewChatButton = () => (
        <button type="button" onClick={startNewChat} disabled={blocked || isStreaming}
            className="app-focus touch-target-44 rounded-full border border-border/70 bg-card/60 px-3 py-2 text-xs font-medium text-foreground/88 disabled:opacity-50">
            Start new chat
        </button>
    );

    return (
        <div className="ask-page relative flex h-[100dvh] flex-col bg-background"
            style={viewport.height === null ? undefined : {
                height: `min(100dvh, ${viewport.height}px)`, top: viewport.offsetTop,
            }}>
            <header className="flex-shrink-0 border-b app-divider px-4 py-3 sm:px-6">
                <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href={backHref}
                            className="app-focus touch-target-44 flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted/60 transition-colors hover:bg-muted"
                            aria-label={backLabel}
                        >
                            <ArrowLeft className="size-4 text-muted-foreground" />
                        </Link>
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10">
                            <ScopeIcon className="size-4 text-primary" weight="duotone" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="truncate text-[0.95rem] font-bold leading-tight text-foreground sm:text-base">{pageTitle}</h1>
                            <p className="truncate text-[0.72rem] text-foreground/80 sm:text-xs">{pageSubtitle}</p>
                        </div>
                    </div>
                    {!isEmptyState && isLibraryScope && (
                        <div className="hidden items-center gap-2 sm:flex">
                            {renderNewChatButton()}
                            {renderLibraryExportButton()}
                        </div>
                    )}
                </div>
            </header>

            {showMobileAskNav && (
                <div className="sticky top-0 z-30 border-b app-divider bg-background/90 backdrop-blur-md lg:hidden overflow-x-auto scrollbar-hide">
                    <div className="flex h-12 min-w-max items-center gap-2 px-4">
                        <Link
                            href={mobileLibraryHref}
                            className={cn(
                                "touch-target-44 app-focus-inset rounded-full px-4 py-1.5 text-[0.9rem] font-medium whitespace-nowrap transition-colors sm:text-sm",
                                isLibraryScope
                                    ? "app-choice app-choice-inset"
                                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                            )}
                            aria-current={isLibraryScope ? "page" : undefined}
                        >
                            Library
                        </Link>
                        <Link
                            href={mobileNotesHref}
                            className={cn(
                                "touch-target-44 app-focus-inset rounded-full px-4 py-1.5 text-[0.9rem] font-medium whitespace-nowrap transition-colors sm:text-sm",
                                !isLibraryScope
                                    ? "app-choice app-choice-inset"
                                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                            )}
                            aria-current={!isLibraryScope ? "page" : undefined}
                        >
                            Current Notes
                        </Link>
                    </div>
                </div>
            )}

            {isLibraryScope ? (
                <div className="min-h-0 flex-1 overflow-hidden">
                    <div className="ask-body mx-auto flex h-full w-full max-w-5xl flex-col px-4 pt-4 safe-area-pb-md sm:px-6 sm:pt-6">
                        <section className="flex h-full min-h-0 flex-1 flex-col">
                            <div className="flex min-h-0 flex-1 flex-col rounded-[28px] border border-border/50 bg-card/35 shadow-[0_0_0_1px_rgba(255,255,255,0.02)] backdrop-blur-sm">
                                <div className="ask-transcript mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-7">
                                    <ChatResponseStatus scope="Library" status={status}
                                        error={hasError ? displayErrorMessage : undefined} hasAnswer={!!latestAssistantMessageId}/>
                                    <div ref={messagesContainerRef} role="region" aria-label="Library conversation" tabIndex={0}
                                        className="app-focus-inset min-h-0 flex-1 overflow-y-auto pr-1 [overflow-anchor:none]">
                                        <div className="space-y-5 pb-2">
                                            {initialLibrarySnapshot && (
                                                <LibraryScopeOverview snapshot={initialLibrarySnapshot} />
                                            )}

                                            {isEmptyState && (
                                                <section className="rounded-[24px] border border-primary/15 bg-gradient-to-br from-card via-card to-primary/5 px-5 py-5 shadow-sm sm:px-6 sm:py-6">
                                                    <div className="min-w-0">
                                                        <p className="text-[0.95rem] font-semibold text-foreground">
                                                            Ask across your reading life
                                                        </p>
                                                        <p className="mt-2 max-w-2xl text-[0.92rem] leading-[1.6] text-muted-foreground sm:text-[0.95rem]">
                                                            Ask about completed items, saved titles, recurring authors, and the ideas inside the passages you&apos;ve kept. Ask My Library can answer both library-inventory questions and content-grounded synthesis questions.
                                                        </p>
                                                        <div className="mt-5">
                                                            <p className="mb-2 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                                                                Good places to start
                                                            </p>
                                                            <div className="flex flex-wrap gap-2.5">
                                                                {STARTER_PROMPTS.map((prompt) => (
                                                                    <button
                                                                        key={prompt}
                                                                        onClick={() => void sendPrompt(prompt)}
                                                                        className="app-focus min-h-11 md:min-h-0 pointer-coarse:min-h-11 rounded-full border border-border/70 bg-background/75 px-3 py-1.5 text-[0.72rem] text-foreground/85 transition-all hover:border-primary/35 hover:bg-primary/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-xs"
                                                                        disabled={blocked || isStreaming}
                                                                    >
                                                                        {prompt}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </section>
                                            )}

                                            {displayMessages.map((message, index) => {
                                                const followUpActions = message.followups === null ? FOLLOW_UP_ACTIONS
                                                    : message.followups.questions.map(question => ({ label: question, prompt: question }));
                                                const isLatestAnswer = message.role === "assistant" && message.id === latestAssistantMessageId;
                                                const showFollowUpActions = !blocked && !isStreaming && !hasError && isLatestAnswer
                                                    && message.followups?.status !== 'pending' && followUpActions.length > 0;

                                                return (
                                                    <div key={message.id} className="space-y-3">
                                                        <div
                                                            className={cn(
                                                                "flex w-full gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300",
                                                                message.role === "user" ? "justify-end pr-1 sm:pr-2" : "justify-start"
                                                            )}
                                                        >
                                                            {message.role === "assistant" && (
                                                                <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20">
                                                                    <Bot className="size-4 text-primary" />
                                                                </div>
                                                            )}

                                                            <div
                                                                className={cn(
                                                                    "rounded-2xl shadow-sm",
                                                                    message.role === "user"
                                                                        ? "max-w-[80%] rounded-tr-sm bg-primary px-4 py-3.5 text-primary-foreground sm:max-w-[72%]"
                                                                        : "max-w-[88%] rounded-tl-sm border border-border/40 bg-card/90 px-5 py-4 text-foreground sm:max-w-[78%]"
                                                                )}
                                                            >
                                                                <div
                                                                    className={cn(
                                                                        "prose prose-sm max-w-none [&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]",
                                                                        message.role === "user"
                                                                            ? "text-primary-foreground [&_*]:text-primary-foreground"
                                                                            : "leading-[1.6] text-[0.92rem] text-foreground/95 [&_p]:my-0 [&_p+p]:mt-4 sm:max-w-[70ch] sm:text-[0.98rem] sm:leading-7"
                                                                    )}
                                                                >
                                                                    {message.role === "user" ? (
                                                                        <p className="m-0 leading-[1.55] text-[0.9rem] sm:text-[0.95rem]">{message.content}</p>
                                                                    ) : (
                                                                        <>{message.exactQuotation ? <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p> : <ReactMarkdown>{message.content}</ReactMarkdown>}<EvidenceCitations citations={message.citations} /></>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {message.role === "user" && (
                                                                <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                                                                    <User className="size-4 text-secondary-foreground" />
                                                                </div>
                                                            )}
                                                        </div>

                                                        {!blocked && message.role === "assistant" && completedMessages.some(turn => turn.id === message.id) && (
                                                            <SaveInsight ownerKey={ownerKey} known={findSaved(displayMessages[index - 1], message)} message={message} question={displayMessages[index - 1]}
                                                                source={{ kind: "library" }}/>
                                                        )}
                                                        {showFollowUpActions && (
                                                            <div className="ml-11 flex flex-wrap gap-2">
                                                                {followUpActions.map((action) => (
                                                                    <button
                                                                        key={action.label}
                                                                        onClick={() => void sendPrompt(action.prompt)}
                                                                        className="max-w-full whitespace-normal app-focus min-h-11 md:min-h-0 pointer-coarse:min-h-11 rounded-full border border-border/65 bg-background/80 px-3 py-1.5 text-left text-[0.7rem] font-medium text-muted-foreground [overflow-wrap:anywhere] transition-all hover:border-primary/35 hover:bg-primary/5 hover:text-foreground sm:text-[0.72rem]"
                                                                    >
                                                                        {action.label}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                        {isStreaming && !hasError && isLatestAnswer && message.followups?.status === 'pending' && (
                                                            <p className="ml-11 text-xs text-muted-foreground" role="status">Preparing suggestions…</p>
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
                                                        <span className="text-[0.9rem] font-medium text-muted-foreground sm:text-sm">
                                                            Reading your library...
                                                        </span>
                                                    </div>
                                                </div>
                                            )}

                                            {hasError && (
                                                <div className="flex w-full gap-3 animate-in fade-in">
                                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-destructive/20">
                                                        <Bot className="size-4 text-error-ink" />
                                                    </div>
                                                    <div className="rounded-2xl rounded-tl-sm border border-destructive/20 bg-destructive/10 px-4 py-3.5">
                                                        <p className="text-[0.9rem] font-medium text-error-ink sm:text-sm">
                                                            {displayErrorMessage}
                                                        </p>
                                                        <button type="button" onClick={() => void retry()} className="app-focus min-h-11 text-sm font-medium underline underline-offset-4" disabled={blocked || isStreaming}>Try again</button>
                                                    </div>
                                                </div>
                                            )}

                                            <div ref={messagesEndRef} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="ask-footer flex-shrink-0 bg-gradient-to-b from-transparent via-background/90 to-background/95 px-0 pt-4 safe-area-pb-lg sm:px-0">
                                <div className="ask-composer mx-auto w-full max-w-4xl rounded-[24px] border border-border/45 bg-card/30 px-3 pt-3 pb-2 shadow-[0_-1px_0_rgba(255,255,255,0.02)] backdrop-blur-sm">
                                    <div className="ask-extras">
                                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="rounded-full border border-border/70 bg-card/60 px-2.5 py-1 text-[0.68rem] font-medium text-foreground/88">
                                                    {libraryComposerLabel}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <div className="flex items-center gap-2 sm:hidden">
                                                    {!isEmptyState && renderNewChatButton()}
                                                    {renderLibraryExportButton()}
                                                </div>
                                                <span className="hidden text-[0.65rem] text-muted-foreground sm:inline">
                                                    Enter to send · Shift+Enter for newline
                                                </span>
                                            </div>
                                        </div>

                                        {blocked && <ChatSessionStatus state={verificationState} onRetry={retryVerification}/>}
                                        {!blocked && !isStreaming && <InsightFollowUp ownerKey={ownerKey}
                                            source={{ kind: "library" }} draft={input} change={setInput} focus={() => textareaRef.current?.focus()}/>}
                                    </div>
                                    <form
                                        onSubmit={onSubmit}
                                        className="relative flex items-end gap-2 overflow-hidden rounded-2xl border app-composer app-field bg-card shadow-sm transition-colors"
                                    >
                                        <textarea
                                            ref={textareaRef}
                                            value={input}
                                            onChange={(e) => setInput(e.target.value)}
                                            placeholder={libraryComposerPlaceholder}
                                            className="flex-1 max-h-40 min-h-[52px] max-[375px]:min-h-[68px] w-full resize-none overflow-y-auto bg-transparent px-4 py-3 text-[0.92rem] outline-none placeholder:text-muted-foreground sm:py-3.5 sm:text-[0.95rem]"
                                            rows={1}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                                    e.preventDefault();
                                                    void onSubmit();
                                                }
                                            }}
                                            aria-label="Ask a question about your library"
                                        />
                                        <div className="mb-2 mr-2">
                                            <button
                                                type="submit"
                                                disabled={!input.trim() || blocked || isStreaming}
                                                className="app-focus flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                                                aria-label="Send message"
                                            >
                                                {isStreaming ? (
                                                    <Loader2 className="size-4 animate-spin" />
                                                ) : (
                                                    <Send className="size-4 ml-0.5" />
                                                )}
                                            </button>
                                        </div>
                                    </form>
                                    <p className="ask-hint mt-2 text-center text-xs text-muted-foreground">
                                        Library-scoped assistant · Grounded in your library metadata, reading history, and saved passages when relevant.
                                    </p>
                                    {!recovery.durable && (input || messages.length > 0) && (
                                        <p role="status" className="mt-2 text-xs text-muted-foreground">
                                            Reload recovery is unavailable. Keep this tab open to retain your chat.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            ) : (
                <div className="min-h-0 flex-1 overflow-hidden">
                    <div className="ask-body mx-auto flex h-full w-full max-w-5xl flex-col px-4 pt-4 safe-area-pb-md sm:px-6 sm:pt-6">
                            <NotesAskPanel
                                currentScope={notesChatScope}
                                onClose={() => {}}
                                variant="page"
                            />

                    </div>
                </div>
            )}
        </div>
    );
}
