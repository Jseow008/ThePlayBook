"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Bot, ChevronRight, Highlighter, Lightbulb, LoaderCircle, NotebookPen, Podcast, RotateCcw, User } from "lucide-react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { GuideTip, useGuideIntro, type Guide } from "./GuideTip";
import { deepSegment, demo } from "./landingDemoContent";
import { libraryQuestions, type SamplePrompt, type SampleSource } from "./libraryQuestions";
import library from "./sampleLibrary.json";
import authorQuestions from "./sampleConversation.json";
import styles from "./LandingPage.module.css";

const THINK_MS = 800;
const REPLY_MS = 5000;
const modes = ["Ask My Library", "Ask the Author"] as const;
type Mode = typeof modes[number];
type Preview = "library" | SampleSource;

const entries = {
  passage: { label: "Passage", icon: BookOpen },
  highlight: { label: "Highlight", icon: Highlighter },
  note: { label: "Note", icon: NotebookPen },
  reflection: { label: "Reflection", icon: Lightbulb },
};

interface SampleChatProps {
  covers: string[];
  authorCover: ReactNode;
  title: string;
  active: boolean;
}

export function LandingSampleChat({ title, active, covers, authorCover }: SampleChatProps) {
  const [mode, setMode] = useState<Mode>("Ask My Library");
  return (
    <div className={styles.chat}>
      <div className={styles.chatModes} role="group" aria-label="Choose AI mode">
        {modes.map(name => (
          <button type="button" key={name} aria-pressed={mode === name} onClick={() => setMode(name)}>
            {name}
          </button>
        ))}
      </div>
      {modes.map(name => (
        <div key={name} hidden={name !== mode} className={styles.conversation}>
          <Conversation authorCover={authorCover} covers={covers} title={title} active={active && name === mode} isLibrary={name === "Ask My Library"} />
        </div>
      ))}
    </div>
  );
}

function Conversation({ title, active, isLibrary, covers, authorCover }: SampleChatProps & { isLibrary: boolean }) {
  const prompts: SamplePrompt[] = isLibrary ? libraryQuestions : authorQuestions;
  const [history, setHistory] = useState<SamplePrompt[]>([]);
  const [progress, setProgress] = useState(1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const [guide, setGuide] = useState<Guide>("waiting");
  const thread = useRef<HTMLDivElement>(null);
  const latestTurn = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const latest = history.at(-1);
  // Introduce the fourth recording as a follow-up without changing any prompt/reply pairs.
  const remaining = latest ? prompts.filter(item => !history.includes(item))
    : prompts.slice(0, 3);
  const busy = progress < 1;

  useEffect(() => {
    if (!latest || !busy) return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start - THINK_MS;
      if (elapsed >= 0) setProgress(Math.min(1, elapsed / REPLY_MS));
    }, 50);
    return () => window.clearInterval(timer);
  }, [latest, busy]);

  useGuideIntro(thread, guide, setGuide, active && isLibrary && !preview && !latest);
  const tip = !active || !isLibrary || !guide || preview || busy ? null
    : !latest ? (guide === "general" ? "chatChoose" : "chatStart")
    : latest.sources?.length ? "chatSources" : null;

  // Follow a new turn only until its beginning reaches the top of the thread.
  useLayoutEffect(() => {
    const el = thread.current;
    if (!active || preview || !el || !follow.current) return;
    const turn = latestTurn.current;
    if (!turn) el.scrollTop = 0;
    else el.scrollTop += turn.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
    if (!busy) follow.current = false;
  }, [active, progress, latest, preview, busy]);

  function ask(prompt: SamplePrompt) {
    if (busy) return;
    follow.current = true;
    setProgress(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : -1);
    setHistory(previous => [...previous, prompt]);
    thread.current?.focus({ preventScroll: true });
  }

  function openPreview(view: Preview, trigger: HTMLButtonElement) {
    returnFocus.current = trigger;
    if (view !== "library") setGuide(null);
    if (!busy) follow.current = false;
    setPreview(view);
  }

  function backToChat() {
    setPreview(null);
    requestAnimationFrame(() => returnFocus.current?.focus({ preventScroll: true }));
  }

  return (
    <>
      <div className={styles.chatHeader} hidden={!!preview}>
        {isLibrary ? (
          <button type="button" className={styles.openLibrary} onClick={e => openPreview("library", e.currentTarget)}>
            <span className={styles.coverStack} aria-hidden="true">
              {covers.length ? covers.map(url => (
                <i key={url}>
                  <ResilientImage src={url} alt="" fill sizes="32px" surface="content-card"
                    fallback={<BookOpen size={16} />} />
                </i>
              )) : <BookOpen size={20} />}
            </span>
            <span>
              <strong>View sample library</strong>
              <small>4 books · 1 podcast</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <>
            {authorCover}
            <div>
              <strong>{demo.credit}</strong>
              <p>{title} · {deepSegment.title}</p>
              <small>AI persona demo.</small>
            </div>
          </>
        )}
        {latest && (
          <button type="button" className={styles.reset} onClick={() => {
            setHistory([]);
            setProgress(1);
            follow.current = true;
            thread.current?.focus({ preventScroll: true });
          }} aria-label="Restart conversation">
            <RotateCcw size={16} aria-hidden="true" /> <span>Restart</span>
          </button>
        )}
      </div>
      {preview && <ChatPreview preview={preview} onBack={backToChat} />}
      <div className={styles.thread} ref={thread} role="region" tabIndex={0} aria-label="Sample conversation" hidden={!!preview}
        onWheel={() => { follow.current = false; }}
        onTouchMove={() => { follow.current = false; }}
        onPointerDown={() => { follow.current = false; }}
        onKeyDown={e => {
          if (e.key === "Escape") setGuide(null);
          if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) follow.current = false;
        }}>
        {!latest && !isLibrary && (
          <div className={styles.chatIntro}>
            <strong>Explore the ideas</strong>
            <p>Clarify an idea, challenge an argument, or go deeper as you read.</p>
          </div>
        )}
        {history.map(item => {
          const streaming = item === latest && busy;
          return (
            <div key={item.question} ref={item === latest ? latestTurn : undefined}>
              <div className={styles.userRow}>
                <p className={styles.question}>{item.question}</p>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><User size={16} aria-hidden="true" /></span>
              </div>
              {!streaming && item.sources && item.sources.length > 0 && (
                <details className={styles.sources}>
                  <summary><BookOpen size={15} aria-hidden="true" /> Sources ({item.sources.length}) <ChevronRight size={15} aria-hidden="true" /></summary>
                  <div role="group" aria-label="Sources">
                    {item.sources.map((ref) => {
                      const { label, icon: Icon } = entries[ref.kind];
                      return (
                        <button type="button" key={ref.item + ref.kind + (ref.kind === "passage" ? ref.segment : "")}
                          onClick={event => openPreview(ref, event.currentTarget)}>
                          <Icon size={15} aria-hidden="true" />
                          <span>{library[ref.item].title}{ref.kind === "passage" && " · " + ref.segment}</span>
                          <small>{label}</small>
                          <ChevronRight size={15} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}
              <div className={styles.botRow}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary"><Bot size={16} aria-hidden="true" /></span>
                {streaming && progress < 0 ? (
                  <p className={styles.thinking}><LoaderCircle size={16} aria-hidden="true" /> Thinking...</p>
                ) : item.blocks ? (
                  <ExtractReply blocks={item.blocks} length={streaming ? Math.ceil(progress * item.reply.length) : item.reply.length} streaming={streaming} />
                ) : (
                  <p className={styles.reply} aria-hidden={streaming}>
                    {streaming ? item.reply.slice(0, Math.ceil(progress * item.reply.length)) : item.reply}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <span role="status" className="sr-only">{busy ? "Preparing sample reply" : latest?.reply}</span>
        {!busy && remaining.length > 0 && (
          <div className={styles.questions} data-library={isLibrary} role="group" aria-label="Sample questions">
            {latest && <p className={styles.noteLabel}>Ask another question</p>}
            {remaining.map(item => (
              <button type="button" key={item.question} onClick={() => ask(item)}>
                {item.question}<ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
      {tip && <div className={styles.chatTip}>
        <GuideTip feature="Ask AI" step={tip} dismiss={() => setGuide(null)} />
      </div>}
    </>
  );
}

function ExtractReply({ blocks, length, streaming }: {
  blocks: NonNullable<SamplePrompt["blocks"]>;
  length: number;
  streaming: boolean;
}) {
  const visible = [];
  let offset = 0;
  for (const block of blocks) {
    if (offset >= length) break;
    const Tag = block.kind === "title" ? "h3" : block.kind === "excerpt" ? "blockquote" : "p";
    visible.push(
      <Tag key={offset} data-kind={block.kind}>{block.text.slice(0, length - offset)}</Tag>,
    );
    offset += block.text.length + 1;
  }
  return <div className={styles.reply} aria-hidden={streaming}>{visible}</div>;
}

function ChatPreview({ preview, onBack }: { preview: Preview; onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className={styles.sourcePreview} onKeyDown={e => { if (e.key === "Escape") onBack(); }}>
      <button type="button" ref={back} className={styles.reset} onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> {preview === "library" ? "Back to chat" : "Back to answer"}
      </button>
      {preview === "library" ? <SampleLibrary /> : <SourcePreview source={preview} />}
    </div>
  );
}

function SourcePreview({ source }: { source: SampleSource }) {
  const item = library[source.item];
  return (
    <div role="region" tabIndex={0} aria-label="Sample source" className={styles.thread}>
      <strong>{item.title}</strong>
      {"episode" in item && <p>{item.episode}</p>}
      <p>{item.credit}</p>
      <p>{source.kind === "passage" ? source.segment : item.segment}</p>
      <div className={styles.entry}>
        <p className={styles.noteLabel}>Cited {source.kind}</p>
        <p>{source.kind === "passage" ? source.text : item[source.kind]}</p>
      </div>
    </div>
  );
}

function SampleLibrary() {
  const id = useId();
  const [expanded, setExpanded] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const selected = useRef<HTMLButtonElement>(null);

  // Keep the selected title in view when the previous entry collapses above it.
  useLayoutEffect(() => {
    const container = list.current;
    const button = selected.current;
    if (!container || !button) return;
    container.scrollTop += button.getBoundingClientRect().top - container.getBoundingClientRect().top - 6;
  }, [expanded]);

  return (
    <div className={styles.thread} ref={list} role="region" tabIndex={0} aria-label="Sample library">
      {Object.entries(library).map(([key, item]) => {
        const open = expanded === key;
        const Icon = "episode" in item ? Podcast : BookOpen;
        return (
          <div key={key} className={styles.libraryItem}>
            <button type="button" ref={open ? selected : undefined} aria-expanded={open}
              aria-controls={id + key} onClick={() => setExpanded(open ? null : key)}>
              <Icon size={18} aria-hidden="true" />
              <span>
                <strong>{item.title}</strong>
                <small>{item.credit}</small>
              </span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
            <div id={id + key} hidden={!open} className={styles.savedEntries}>
              {"episode" in item && <strong>{item.episode}</strong>}
              <p>{item.segment}</p>
              {(["highlight", "note", "reflection"] as const).map(kind => {
                const { label, icon: EntryIcon } = entries[kind];
                return (
                  <div key={kind}>
                    <p className={styles.noteLabel}><EntryIcon size={14} aria-hidden="true" />{label}</p>
                    <p>{item[kind]}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
