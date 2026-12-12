"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Bot, BotMessageSquare, ChevronRight, Highlighter, Lightbulb, LoaderCircle, NotebookPen, Podcast, RotateCcw, User } from "lucide-react";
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

export function LandingSampleChat({ title, active }: { title: string; active: boolean }) {
  const [mode, setMode] = useState<Mode>("Ask My Library");
  return (
    <div className={`${styles.chat} reader-dark`}>
      <div className={styles.chatModes} role="group" aria-label="Choose AI mode">
        {modes.map(name => (
          <button type="button" key={name} aria-pressed={mode === name} onClick={() => setMode(name)}>
            {name}
          </button>
        ))}
      </div>
      {modes.map(name => (
        <div key={name} hidden={name !== mode} className={styles.conversation}>
          <Conversation title={title} active={active && name === mode} isLibrary={name === "Ask My Library"} />
        </div>
      ))}
    </div>
  );
}

function Conversation({ title, active, isLibrary }: { title: string; active: boolean; isLibrary: boolean }) {
  const prompts: SamplePrompt[] = isLibrary ? libraryQuestions : authorQuestions;
  const [history, setHistory] = useState<SamplePrompt[]>([]);
  const [progress, setProgress] = useState(1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const firstSource = useRef<HTMLButtonElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const lastReply = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const latest = history.at(-1);
  const remaining = prompts.filter(item => !history.includes(item));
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

  // Reveal the first citation if it fits without pushing the answer out of view.
  useEffect(() => {
    const el = thread.current;
    if (!active || preview || !el || !follow.current) return;
    if (!latest) el.scrollTop = 0;
    else if (lastReply.current) {
      const reply = lastReply.current.getBoundingClientRect();
      const citation = firstSource.current?.getBoundingClientRect();
      const space = Math.max(0, el.clientHeight - reply.height - 20);
      const extra = citation ? Math.min(space, citation.bottom - reply.bottom) : 0;
      const delta = reply.bottom + extra + 12 - el.getBoundingClientRect().bottom;
      // Keep the question and the beginning of long extracts in view.
      const turn = lastReply.current.parentElement;
      const limit = isLibrary && turn ? turn.getBoundingClientRect().top - el.getBoundingClientRect().top : delta;
      if (delta > 0) el.scrollTop += Math.max(0, Math.min(delta, limit));
    }
  }, [active, progress, latest, preview, isLibrary]);

  function ask(prompt: SamplePrompt) {
    if (busy) return;
    follow.current = true;
    setProgress(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : -1);
    setHistory(previous => [...previous, prompt]);
    thread.current?.focus({ preventScroll: true });
  }

  function openPreview(view: Preview, trigger: HTMLButtonElement) {
    returnFocus.current = trigger;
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
            <BookOpen size={21} aria-hidden="true" />
            <span>
              <strong>View sample library</strong>
              <small>4 books · 1 podcast</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <>
            <BotMessageSquare size={22} aria-hidden="true" />
            <div>
              <strong>{demo.credit}</strong>
              <p>{title} · {deepSegment.title}</p>
              <small>Author Persona · AI</small>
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
        onScroll={e => {
          const el = e.currentTarget;
          if (busy && active && !preview) follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 32;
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
            <div key={item.question}>
              <div className={styles.userRow}>
                <p className={styles.question}>{item.question}</p>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><User size={16} aria-hidden="true" /></span>
              </div>
              <div className={styles.botRow} ref={item === latest ? lastReply : undefined}>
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
              {!streaming && item.sources && item.sources.length > 0 && (
                <div className={styles.sources} role="group" aria-label="Sources">
                  <p className={styles.noteLabel}>Sources</p>
                  {item.sources.map((ref, index) => {
                    const { label, icon: Icon } = entries[ref.kind];
                    return (
                      <button type="button" key={ref.item + ref.kind + (ref.kind === "passage" ? ref.segment : "")}
                        ref={item === latest && index === 0 ? firstSource : undefined}
                        onClick={event => openPreview(ref, event.currentTarget)}>
                        <Icon size={15} aria-hidden="true" />
                        <span>{library[ref.item].title}{ref.kind === "passage" && " · " + ref.segment}</span>
                        <small>{label}</small>
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        <span role="status" className="sr-only">{busy ? "Preparing sample reply" : latest?.reply}</span>
        {!busy && remaining.length > 0 && (
          <div className={styles.questions} data-library={isLibrary} role="group" aria-label="Sample questions">
            <p className={styles.noteLabel}>{latest ? "Ask another question" : "Try asking"}</p>
            {remaining.map(item => (
              <button type="button" key={item.question} onClick={() => ask(item)}>{item.question}</button>
            ))}
          </div>
        )}
      </div>
      {!isLibrary && (
        <p className={styles.chatDisclaimer}>Prewritten AI persona demo. {demo.credit} did not write these replies.</p>
      )}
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
