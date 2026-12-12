"use client";

import { useRef, useState } from "react";
import { BookOpen, ChevronRight, Book, Highlighter, MessagesSquare, NotebookPen, Edit3, Trash2, Check } from "lucide-react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { LandingHighlights, LandingNotes } from "./LandingHighlights";
import { LandingSampleChat } from "./LandingSampleChat";
import { demo, sampleReflection, type DemoSource } from "./landingDemoContent";
import styles from "./LandingPage.module.css";

type Passage = (typeof demo.passages)[number];

// A new selection from the same book starts a fresh, in-memory demo.
export function LandingProductDemo({ source, highlight = demo.passages[1] }: {
  source?: DemoSource | null;
  highlight?: Passage;
}) {
  return <Showcase key={highlight.text} source={source} passage={highlight} />;
}

const features = [
  { name: "Highlights", icon: Highlighter, copy: "Save the passages that resonate with you. Revisit them whenever you need them." },
  { name: "Notes", icon: NotebookPen, copy: "Capture your thoughts alongside the ideas that inspired them." },
  { name: "Reflections", icon: BookOpen, copy: "Pause, reflect and connect what you’ve learned to your own experiences." },
  { name: "Ask AI", icon: MessagesSquare, copy: "Connect ideas across your library or explore a book with an AI author persona." },
] as const;

type Feature = (typeof features)[number]["name"];

function Showcase({ source, passage }: { source?: DemoSource | null; passage: Passage }) {
  const [active, setActive] = useState<Feature>("Highlights");
  const [chatOpened, setChatOpened] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  function choose(name: Feature) {
    if (active === name) return;
    if (panel.current) panel.current.scrollTop = 0;
    if (name === "Ask AI") setChatOpened(true);
    setActive(name);
  }

  return (
    <section id="how-it-works" className={styles.demo} aria-labelledby="demo-step">
      <div className={`${styles.wrap} ${styles.demoGrid}`}>
        <div className={styles.guide}>
          <h2 id="demo-step">Go beyond <em>the summary.</em></h2>
          <div className={styles.featureCopy} aria-live="polite">
            {features.map(({ name, copy }) => (
              <p key={name} aria-hidden={active !== name}>{copy}</p>
            ))}
          </div>
          <div className={styles.features} role="group" aria-label="Explore Netflux features">
            {features.map(({ name, icon: Icon }) => (
              <button type="button" key={name} aria-pressed={active === name}
                aria-controls="feature-sample" onClick={() => choose(name)}>
                <Icon size={18} aria-hidden="true" />{name}
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <div id="feature-sample" data-chat={active === "Ask AI"} className={`${styles.paper} ph-no-capture`} role="group"
          ref={panel} tabIndex={-1} aria-label={active}>
          {active !== "Ask AI" && <BookSource source={source} />}
          <LandingHighlights active={active === "Highlights"} initial={passage.text} />
          <LandingNotes active={active === "Notes"} passage={passage} />
          <div hidden={active !== "Reflections"} className={styles.featureBody}>
            <ReflectionSample />
          </div>
          <div hidden={active !== "Ask AI"} className={styles.featureBody}>
            {chatOpened && <LandingSampleChat active={active === "Ask AI"} title={source?.title || demo.title} />}
          </div>
        </div>
      </div>
    </section>
  );
}

function BookSource({ source }: { source?: DemoSource | null }) {
  const fallback = <Book size={18} aria-hidden="true" />;
  return (
    <div className={styles.interview}>
      <span className={styles.miniature}>
        {source?.cover_image_url ? (
          <ResilientImage src={source.cover_image_url} alt="" fill sizes="42px"
            surface="content-card" fallback={fallback} />
        ) : fallback}
      </span>
      <div>
        <p className={styles.interviewTitle}>{source?.title || demo.title}</p>
        <p className={styles.interviewCredit}>{demo.credit}</p>
      </div>
    </div>
  );
}

const reflectionLimit = 1000;

function ReflectionSample() {
  const [saved, setSaved] = useState("");
  const [draft, setDraft] = useState(sampleReflection);
  const [editing, setEditing] = useState(true);
  const field = useRef<HTMLTextAreaElement>(null);

  function edit(value: string) {
    setDraft(value);
    setEditing(true);
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  }

  return (
    <form className={styles.reflection} onSubmit={e => {
      e.preventDefault();
      if (!draft.trim()) return;
      setSaved(draft.trim());
      setEditing(false);
    }}>
      <p id="reflection-prompt" className="text-base font-medium leading-7">What idea do you want to remember from this?</p>
      {editing ? <>
        <textarea ref={field} aria-labelledby="reflection-prompt" aria-describedby="reflection-help"
          className="ph-no-capture" autoComplete="off" maxLength={reflectionLimit}
          placeholder="A few sentences is enough." value={draft} onChange={e => setDraft(e.target.value)} />
        <div className={styles.counter}>
          <span id="reflection-help">Private to this demo</span>
          <span>{draft.length} / {reflectionLimit}</span>
        </div>
      </> : <p className={styles.savedText}>{saved}</p>}
      <div key={editing ? "editor" : "saved"} className={styles.sampleFooter}>
        {editing ? <>
          <button type="submit" disabled={!draft.trim()} className={styles.primary}>
            <Check size={16} aria-hidden="true" /> Save reflection
          </button>
          {saved ? <button type="button" className={styles.reset} onClick={() => setEditing(false)}>Cancel</button>
            : <button type="button" className={styles.reset} onClick={() => edit(draft ? "" : sampleReflection)}>
              {draft ? "Clear text" : "Use example"}
            </button>}
        </> : <>
          <button type="button" className={styles.primary} onClick={() => edit(saved)}>
            <Edit3 size={16} aria-hidden="true" /> Edit reflection
          </button>
          <button type="button" className={styles.reset} onClick={() => { setSaved(""); edit(""); }}>
            <Trash2 size={16} aria-hidden="true" /> Delete reflection
          </button>
        </>}
      </div>
      <small className={styles.disclosure} role="status">
        {editing ? "Your reflection clears when you leave." : "Saved for this visit only."}
      </small>
    </form>
  );
}
