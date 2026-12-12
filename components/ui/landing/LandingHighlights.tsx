"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Check, Edit3, Highlighter, Trash2, X } from "lucide-react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { getTrimmedSelection } from "@/components/reader/selection-utils";
import { HIGHLIGHT_COLOR_CLASSES, type HighlightColor } from "@/lib/highlight-utils";
import { deepSegment, demo, paragraphs } from "./landingDemoContent";
import styles from "./LandingPage.module.css";

type Clip = { start: number; end: number; color: HighlightColor; note?: string };
const colors = Object.keys(HIGHLIGHT_COLOR_CLASSES) as HighlightColor[];
const prose = deepSegment.paragraphs.join(" ");

function initialClip(initial: string): Clip {
  const phrase = initial === demo.passages[1].text ? "compound interest of self improvement" : initial;
  const start = prose.indexOf(phrase);
  return start < 0 ? { ...paragraphs[0][0], color: "yellow" } : { start, end: start + phrase.length, color: "yellow" };
}

export function LandingHighlights({ initial, active }: { initial: string; active: boolean }) {
  const [clips, setClips] = useState(() => [initialClip(initial)]);
  return active ? <Excerpt clips={clips} onChange={setClips} /> : null;
}

export function LandingNotes({ passage, active }: { passage: typeof demo.passages[number]; active: boolean }) {
  const [notes, setNotes] = useState<Clip[]>(() => {
    const start = prose.indexOf(passage.text);
    return start < 0 ? [] : [{ start, end: start + passage.text.length, color: "blue", note: passage.note }];
  });
  return active ? <Excerpt notes clips={notes} onChange={setNotes} /> : null;
}

function Excerpt({ clips, onChange, notes = false }: { clips: Clip[]; onChange: (clips: Clip[]) => void; notes?: boolean }) {
  const [draft, setDraft] = useState<Clip | null>(null);
  const [editing, setEditing] = useState(false);
  const pendingClick = useRef<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const saved = clips.find(c => c.start === draft?.start && c.end === draft.end);

  useEffect(() => {
    if (editing) return;
    function selectionChanged() {
      const selection = window.getSelection();
      const el = root.current;
      if (!selection?.rangeCount || selection.isCollapsed || !el) return;
      const range = selection.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) {
        setDraft(null);
        return;
      }
      const trimmed = getTrimmedSelection(range, el);
      setDraft(trimmed ? { start: trimmed.anchorStart, end: trimmed.anchorEnd, color: "yellow" } : null);
    }
    function dismiss(e: PointerEvent) {
      window.clearTimeout(pendingClick.current);
      if (!menu.current?.contains(e.target as Node)) setDraft(null);
    }
    document.addEventListener("selectionchange", selectionChanged);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      window.clearTimeout(pendingClick.current);
      document.removeEventListener("selectionchange", selectionChanged);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [editing]);

  function close() {
    window.getSelection()?.removeAllRanges();
    setDraft(null);
    setEditing(false);
  }

  function save(next: Clip) {
    const remaining = clips.filter(c => c.end <= next.start || c.start >= next.end);
    onChange([...remaining, next].sort((a, b) => a.start - b.start));
    close();
  }

  return (
    <div className={styles.featureBody} onKeyDown={e => {
      if (e.key === "Escape") close();
    }}>
      <div className={styles.segmentTitle} id="deep-title">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-sm font-bold text-primary">01</span>
        <strong className="text-base font-semibold leading-snug sm:text-lg">{deepSegment.title}</strong>
      </div>
      {notes && <p className={styles.noteHint}>Select words or tap a sentence to add a note. Tap blue text to revisit a note.</p>}
      <div ref={root} className={`${styles.excerpt} reader-dark reading-copy reading-copy-prose reading-copy-strong reader-size-medium reader-font-serif reader-spacing-default`}
        role="group" aria-labelledby="deep-title" aria-describedby="highlight-help">
        {paragraphs.map((paragraph, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <p>
              {paragraph.map(({ text, start, end }, j) => {
                const marks = clips.filter(c => c.start < end && c.end > start);
                let offset = start;
                const parts = marks.map(c => {
                  const before = prose.slice(offset, Math.max(start, c.start));
                  offset = Math.min(end, c.end);
                  return <Fragment key={c.start}>{before}<span data-start={c.start}
                    className={HIGHLIGHT_COLOR_CLASSES[c.color].bg} title={notes ? "View note" : "Edit highlight"}>
                    {prose.slice(Math.max(start, c.start), offset)}</span></Fragment>;
                });
                function activate(clip?: Clip) {
                  if (window.getSelection()?.isCollapsed === false) return;
                  if (editing) return;
                  if (clip) setDraft(clip);
                  else if (notes) setDraft({ start, end, color: "blue" });
                  else save({ start, end, color: "yellow" });
                }
                return <Fragment key={text}>
                  {j > 0 && " "}
                  <span role="button" tabIndex={0} aria-pressed={marks.length > 0} className={styles.sentence}
                    onClick={e => {
                      const id = (e.target as Element).closest("[data-start]")?.getAttribute("data-start");
                      const clip = marks.find(c => c.start === Number(id ?? -1)) ?? marks[0];
                      if (!e.detail) return activate(clip);
                      // Leave text intact while the browser detects native double-clicks.
                      if (e.detail === 1 && window.getSelection()?.isCollapsed !== false) {
                        pendingClick.current = window.setTimeout(() => activate(clip), 250);
                      }
                    }}
                    onKeyDown={e => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        activate(marks[0]);
                      }
                    }}>
                    {parts}{prose.slice(offset, end)}
                  </span>
                </Fragment>;
              })}
            </p>
          </Fragment>
        ))}
      </div>
      {draft && notes && (
        <div ref={menu} className={styles.noteMenu} role="group" aria-label="Note actions">
          <NoteActions key={draft.start + ":" + draft.end} clip={saved ?? draft}
            editing={editing} edit={() => {
              window.getSelection()?.removeAllRanges();
              setEditing(true);
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_started" });
            }}
            conflict={!saved && clips.some(c => c.start < draft.end && c.end > draft.start)}
            save={note => {
              save({ ...draft, color: "blue", note });
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_completed" });
            }}
            remove={() => { onChange(clips.filter(c => c !== saved)); close(); }}
            close={close} />
        </div>
      )}
      {draft && !notes && (
        <div ref={menu} className={styles.clipMenu} role="group" aria-label="Highlight actions"
          onMouseDown={e => e.preventDefault()}>
          {saved ? <>
            <div className={styles.swatches}>
              {colors.map(color => <button key={color} type="button" aria-label={color + " highlight"}
                aria-pressed={saved.color === color} onClick={() => save({ ...saved, color })}>
                <span className={HIGHLIGHT_COLOR_CLASSES[color].swatch}>{saved.color === color && <Check size={14} />}</span>
              </button>)}
            </div>
            <button type="button" aria-label="Delete highlight" onClick={() => {
              onChange(clips.filter(c => c !== saved));
              close();
            }}><Trash2 size={16} /></button>
          </> : <button type="button" onClick={() => save(draft)}>
            <Highlighter size={16} className="text-highlight-yellow" />Highlight
          </button>}
          <button type="button" aria-label="Close highlight actions" onClick={close}><X size={16} /></button>
        </div>
      )}
      <p id="highlight-help" className={styles.highlightHelp}>
        {notes ? "Notes are private to this demo and clear when you leave."
          : "Tap a sentence or select words to highlight. Tap a highlight to change its colour or remove it."}
      </p>
    </div>
  );
}

function NoteActions({ clip, editing, edit, conflict, save, remove, close }: {
  clip: Clip; editing: boolean; edit: () => void; conflict: boolean;
  save: (text: string) => void; remove: () => void; close: () => void;
}) {
  const [text, setText] = useState(clip.note ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus({ preventScroll: true });
  }, [editing]);
  const quote = prose.slice(clip.start, clip.end);
  if (editing) return (
    <form onSubmit={e => {
      e.preventDefault();
      if (text.trim()) save(text.trim());
    }}>
      <blockquote>{quote}</blockquote>
      <textarea ref={field} aria-label="Your note" className="ph-no-capture" rows={3} maxLength={1000}
        autoComplete="off" value={text} placeholder="Add a note..." onChange={e => setText(e.target.value)} />
      <div>
        <small>This visit only</small>
        <button type="button" onClick={close}>Cancel</button>
        <button className={styles.saveNote} type="submit" disabled={!text.trim()}><Check size={15} />Save note</button>
      </div>
    </form>
  );
  return <>
    {clip.note && <p className={styles.savedText}>{clip.note}</p>}
    <div>
      {conflict ? <small>Select a passage outside the existing note.</small> :
        <button type="button" onClick={edit}><Edit3 size={16} className="text-highlight-blue" />{clip.note ? "Edit note" : "Add note"}</button>}
      {clip.note && <button type="button" aria-label="Delete note" onClick={remove}><Trash2 size={16} /></button>}
      <button type="button" aria-label="Close note" onClick={close}><X size={16} /></button>
    </div>
  </>;
}
