"use client";

import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Edit3, Highlighter, Trash2, X } from "lucide-react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { getTrimmedSelection } from "@/components/reader/selection-utils";
import { HIGHLIGHT_COLOR_CLASSES, type HighlightColor } from "@/lib/highlight-utils";
import { deepSegment, paragraphs } from "./landingDemoContent";
import { DemoTypography } from "./DemoTypography";
import { GuideTip, useGuideIntro, type Guide } from "./GuideTip";
import styles from "./LandingPage.module.css";

type Clip = { start: number; end: number; color: HighlightColor; note?: string };
const colors = Object.keys(HIGHLIGHT_COLOR_CLASSES) as HighlightColor[];
const prose = deepSegment.paragraphs.join(" ");

export function LandingExcerpt({ active, notes = false }: { active: boolean; notes?: boolean }) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [guide, setGuide] = useState<Guide>("waiting");
  useEffect(() => {
    if (guide !== "done") return;
    const timer = window.setTimeout(() => setGuide(null), 3000);
    return () => window.clearTimeout(timer);
  }, [guide]);
  return active ? <Excerpt notes={notes} clips={clips} onChange={setClips} guide={guide} onGuide={setGuide} /> : null;
}

function Excerpt({ clips, onChange, notes = false, guide, onGuide }: {
  clips: Clip[];
  onChange: (clips: Clip[]) => void;
  notes?: boolean;
  guide: Guide;
  onGuide: (step: Guide) => void;
}) {
  const typography = useContext(DemoTypography);
  const [beforeDelete, setBeforeDelete] = useState<Clip[] | null>(null);
  const [draft, setDraft] = useState<Clip | null>(null);
  const [editing, setEditing] = useState(false);
  const pendingClick = useRef<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLSpanElement | null>(null);
  const saved = clips.find(c => c.start === draft?.start && c.end === draft.end);

  const step = guide === null || (guide === "done" && draft) ? null : draft ? (saved ? "colour" : "select")
    : typeof guide === "number" ? "edit" : guide === "waiting" ? "general" : guide;
  const intro = useGuideIntro(root, guide, onGuide);
  const noteStep = guide === null || saved ? null : editing ? "writeNote" : draft ? null
    : typeof guide === "number" ? "revisitNote" : guide === "start" ? "startNote" : "general";
  function editNote() {
    window.getSelection()?.removeAllRanges();
    setEditing(true);
    captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_started" });
  }

  useLayoutEffect(() => {
    const passage = root.current;
    const popup = menu.current;
    const body = passage?.parentElement;
    if (!notes || !draft || !passage || !popup || !body) return;
    function position() {
      if (!passage || !popup || !body || !draft) return;
      const bounds = body.getBoundingClientRect();
      const mobile = window.matchMedia("(max-width: 740px)").matches;
      const selection = window.getSelection();
      const anchor = passage.querySelector<HTMLElement>(`[data-start="${draft.start}"]`);
      const rect = anchor?.getBoundingClientRect() ??
        (selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect?.() : null);
      if (!rect || !bounds.height) return;
      const gap = 10;
      const height = popup.offsetHeight;
      const bottom = bounds.height - (mobile ? 22 : 68) - height;
      const above = rect.top - bounds.top - gap - height;
      const below = rect.bottom - bounds.top + gap;
      const top = mobile ? bottom : below <= bottom ? below : above >= 0 ? above :
        rect.top - bounds.top > bounds.bottom - rect.bottom ? 0 : bottom;
      popup.style.top = Math.max(0, top) + "px";
      const center = rect.left + rect.width / 2 - bounds.left;
      popup.style.left = mobile ? "0" : Math.max(0, Math.min(bounds.width - popup.offsetWidth, center - popup.offsetWidth / 2)) + "px";
      if (mobile && anchor) {
        const start = passage.getBoundingClientRect().top + 4;
        const end = bounds.top + top - gap;
        const shift = Math.min(rect.top - start, Math.max(0, rect.bottom - end));
        if (Math.abs(shift) >= 1) passage.scrollTop += shift;
      }
    }
    if (!body.offsetHeight) return;
    position();
    const observer = new ResizeObserver(position);
    observer.observe(body);
    observer.observe(popup);
    observer.observe(passage);
    function followSelection() {
      if (!window.matchMedia("(max-width: 740px)").matches) position();
    }
    passage.addEventListener("scroll", followSelection);
    return () => {
      observer.disconnect();
      passage.removeEventListener("scroll", followSelection);
    };
  }, [notes, draft, editing, typography]);

  const action = !draft ? null : notes ? (editing ? "editor" : "note") : saved ? "colour" : "select";
  useLayoutEffect(() => {
    const controls = menu.current;
    if (!action || !controls || (notes && !editing && !saved)) return;
    if (action === "colour" && trigger.current) {
      controls.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    // Reveal the entire control group once, without chasing a drag selection.
    const dock = notes ? controls : controls.parentElement;
    if (!dock) return;
    // Measure after focus and layout have settled, including the sticky header.
    const frame = requestAnimationFrame(() => {
      const bounds = dock.getBoundingClientRect();
      if (!bounds.height) return;
      const header = parseFloat(getComputedStyle(dock).getPropertyValue("--nav-height")) || 0;
      const above = bounds.top - header - 8;
      const below = bounds.bottom - window.innerHeight + 12;
      if (above < 0 || below > 0) {
        window.scrollBy({ top: above < 0 ? above : below, behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [action, notes, editing, saved]);

  useEffect(() => {
    function selectionChanged() {
      if (editing) return;
      const selection = window.getSelection();
      const el = root.current;
      if (!selection?.rangeCount || selection.isCollapsed || !el) return;
      const range = selection.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) {
        setDraft(null);
        return;
      }
      trigger.current = null;
      const trimmed = getTrimmedSelection(range, el);
      if (trimmed && intro) onGuide("general");
      setDraft(trimmed ? { start: trimmed.anchorStart, end: trimmed.anchorEnd, color: "yellow" } : null);
    }
    function dismiss(e: PointerEvent) {
      window.clearTimeout(pendingClick.current);
      if (e.target instanceof Element && e.target.closest("[data-guide-tip]")) return;
      if (!menu.current?.contains(e.target as Node)) {
        trigger.current = null;
        setEditing(false);
        setDraft(null);
      }
    }
    document.addEventListener("selectionchange", selectionChanged);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("selectionchange", selectionChanged);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [editing, intro, onGuide]);

  // Cancelling the introduction must not cancel the tap that triggered it.
  useEffect(() => () => window.clearTimeout(pendingClick.current), []);

  function close() {
    window.getSelection()?.removeAllRanges();
    setDraft(null);
    setEditing(false);
    const source = trigger.current;
    trigger.current = null;
    if (source) {
      source.focus({ preventScroll: true });
      if (!notes) source.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }

  function remove() {
    if (!saved) return;
    setBeforeDelete(clips);
    onChange(clips.filter(c => c !== saved));
    onGuide(null);
    close();
  }

  function save(next: Clip) {
    setBeforeDelete(null);
    const remaining = clips.filter(c => c.end <= next.start || c.start >= next.end);
    onChange([...remaining, next].sort((a, b) => a.start - b.start));
    if (guide !== null && guide !== "done") onGuide(saved ? "done" : next.start);
    close();
  }

  const undo = beforeDelete && !draft && (
    <div className={styles.deleteFeedback} role="status">
      {notes ? "Note deleted." : "Highlight deleted."}
      <button type="button" onClick={() => {
        onChange(beforeDelete);
        setBeforeDelete(null);
      }}>Undo</button>
    </div>
  );

  const visibleClips = notes && editing && draft && !saved
    ? [...clips, { ...draft, color: "blue" as const }].sort((a, b) => a.start - b.start)
    : clips;

  return (
    <div data-notes={notes} className={`${styles.featureBody} ${styles.readerBody}`} onKeyDown={e => {
      if (e.key !== "Escape") return;
      if (draft) close();
      else onGuide(null);
    }}>
      <div className={styles.segmentTitle} id="deep-title">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-sm font-bold text-primary">01</span>
        <strong className="text-base font-semibold leading-snug">{deepSegment.title}</strong>
      </div>
      <div ref={root} className={`${styles.excerpt} reading-copy reading-copy-prose reading-copy-strong ${typography}`}
        role="group" aria-labelledby="deep-title" aria-describedby={notes ? (noteStep ? "note-help" : undefined) : step ? "highlight-help" : undefined}>
        {paragraphs.map((paragraph, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <p>
              {paragraph.map(({ text, start, end }, j) => {
                const marks = visibleClips.filter(c => c.start < end && c.end > start);
                let offset = start;
                const parts = marks.map(c => {
                  const before = prose.slice(offset, Math.max(start, c.start));
                  offset = Math.min(end, c.end);
                  return <Fragment key={c.start}>{before}<span data-start={c.start}
                    data-guide-target={step === "edit" && c.start === guide ? "" : undefined}
                    className={HIGHLIGHT_COLOR_CLASSES[c.color].bg} title={notes ? (c.note ? "View note" : undefined) : "Edit highlight"}>
                    {prose.slice(Math.max(start, c.start), offset)}</span></Fragment>;
                });
                function activate(clip?: Clip) {
                  if (window.getSelection()?.isCollapsed === false) return;
                  if (editing) return;
                  if (clip) {
                    if (notes) onGuide(null);
                    setDraft(clip);
                  } else if (notes) {
                    setDraft({ start, end, color: "blue" });
                    editNote();
                  }
                  else save({ start, end, color: "yellow" });
                }
                return <Fragment key={text}>
                  {j > 0 && " "}
                  <span role="button" tabIndex={0} aria-pressed={marks.length > 0} className={styles.sentence}
                    data-guide-target={step === "start" && i === 0 && j === 0 ? "" : undefined}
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
                        if (notes || marks.length) trigger.current = e.currentTarget;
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
            editing={editing} edit={editNote}
            conflict={!saved && clips.some(c => c.start < draft.end && c.end > draft.start)}
            save={note => {
              save({ ...draft, color: "blue", note });
              captureAnalyticsEvent("landing_interaction", { source: "landing", action: "demo_completed" });
            }}
            remove={remove}
            close={close} />
        </div>
      )}
      {notes ? (
        <>
          <div className={styles.highlightDock}>
            {undo}
            {noteStep && <GuideTip feature="note" step={noteStep} dismiss={() => onGuide(null)} />}
          </div>
          <small className={styles.noteStatus} role="status">{clips.length > 0 && "Note saved for this session."}</small>
        </>
      ) : (
        <div className={styles.highlightDock}>
          {draft && (
            <div ref={menu} className={styles.clipMenu} role="group" aria-label="Highlight actions"
              onMouseDown={e => e.preventDefault()}>
              {saved ? <>
                <div className={styles.swatches} data-guide-target="">
                  {colors.map(color => <button key={color} type="button" aria-label={color + " highlight"}
                    aria-pressed={saved.color === color} onClick={() => save({ ...saved, color })}>
                    <span className={HIGHLIGHT_COLOR_CLASSES[color].swatch}>{saved.color === color && <Check size={14} />}</span>
                  </button>)}
                </div>
                <DeleteAction label="Delete highlight" remove={remove} />
              </> : <button type="button" data-guide-target="" onClick={() => save(draft)}>
                <Highlighter size={16} className="text-highlight-yellow" />Highlight
              </button>}
              <button type="button" aria-label="Close highlight actions" onClick={close}><X size={16} /></button>
            </div>
          )}
          {undo}
          {step && <GuideTip feature="highlight" step={step} dismiss={() => onGuide(null)} />}
        </div>
      )}
    </div>
  );
}

function DeleteAction({ label, remove }: { label: string; remove: () => void }) {
  return (
    <button type="button" className={styles.deleteAction} aria-label={label} title={label} onClick={remove}>
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}

function NoteActions({ clip, editing, edit, conflict, save, remove, close }: {
  clip: Clip; editing: boolean; edit: () => void; conflict: boolean;
  save: (text: string) => void; remove: () => void; close: () => void;
}) {
  const typography = useContext(DemoTypography);
  const [text, setText] = useState(clip.note ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus({ preventScroll: true });
  }, [editing]);
  if (editing) return (
    <form onSubmit={e => {
      e.preventDefault();
      if (text.trim()) save(text.trim());
    }}>
      <textarea ref={field} aria-label="Your note" className={`ph-no-capture ${typography}`} rows={3} maxLength={1000}
        autoComplete="off" value={text} placeholder="Add a note..." onChange={e => setText(e.target.value)} />
      <div>
        <button type="button" onClick={close}>Cancel</button>
        <button className={styles.saveNote} type="submit" disabled={!text.trim()}><Check size={15} />Save note</button>
      </div>
    </form>
  );
  return <>
    {clip.note && <p className={`${styles.savedText} ${typography}`}>{clip.note}</p>}
    <div>
      {conflict ? <small>Select a passage outside the existing note.</small> :
        <button type="button" onClick={edit}><Edit3 size={16} className="text-highlight-blue" />{clip.note ? "Edit note" : "Add note"}</button>}
      {clip.note && <DeleteAction label="Delete note" remove={remove} />}
      <button type="button" aria-label="Close note" onClick={close}><X size={16} /></button>
    </div>
  </>;
}
