"use client";

import { AskAIIcon } from "@/components/ui/AskAIIcon";

import { useRef, useState } from "react";
import type { FontFamily, FontSize, LineHeight, ReaderTheme } from "@/hooks/useReaderSettings";
import { ReaderAppearanceMenu, type AppearanceSettings } from "@/components/reader/ReaderAppearanceMenu";
import { DemoTypography } from "./DemoTypography";
import { ChevronRight, Book, Highlighter, NotebookPen } from "lucide-react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { LandingExcerpt } from "./LandingHighlights";
import { LandingSampleChat } from "./LandingSampleChat";
import { demo, type DemoSource } from "./landingDemoContent";
import styles from "./LandingPage.module.css";

type Passage = (typeof demo.passages)[number];

// A new selection from the same book starts a fresh, in-memory demo.
export function LandingProductDemo({ source, sampleCovers, highlight = demo.passages[1] }: {
  sampleCovers?: string[];
  source?: DemoSource | null;
  highlight?: Passage;
}) {
  return <Showcase key={highlight.text} source={source} sampleCovers={sampleCovers} />;
}

const features = [
  { name: "Highlights", icon: Highlighter, copy: "Save the passages that resonate with you. Revisit them whenever you need them." },
  { name: "Notes", icon: NotebookPen, copy: "Capture your thoughts alongside the ideas that inspired them." },
  { name: "Ask AI", icon: AskAIIcon, copy: "Connect ideas across your library or explore a book with an AI author persona." },
] as const;

type Feature = (typeof features)[number]["name"];

function Showcase({ source, sampleCovers }: { sampleCovers?: string[]; source?: DemoSource | null }) {
  const [active, setActive] = useState<Feature>("Highlights");
  const [fontSize, setFontSize] = useState<FontSize>("small");
  const [fontFamily, setFontFamily] = useState<FontFamily>("serif");
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("dark");
  const [lineHeight, setLineHeight] = useState<LineHeight>("default");
  const settings = { fontSize, fontFamily, readerTheme, lineHeight, setFontSize, setFontFamily, setReaderTheme, setLineHeight };
  const typography = `reader-size-${fontSize} reader-font-${fontFamily} reader-spacing-${lineHeight}`;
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
        <div id="feature-sample" data-chat={active === "Ask AI"} data-theme={readerTheme} className={`${styles.paper} reader-${readerTheme} ph-no-capture`} role="group"
          ref={panel} tabIndex={-1} aria-label={active}>
          {active !== "Ask AI" && <BookSource source={source} settings={settings} />}
          <DemoTypography.Provider value={typography}>
            <LandingExcerpt active={active === "Highlights"} />
            <LandingExcerpt notes active={active === "Notes"} />
          </DemoTypography.Provider>
          <div hidden={active !== "Ask AI"} className={styles.featureBody}>
            {chatOpened && (
              <LandingSampleChat
                covers={sampleCovers ?? (source?.cover_image_url ? [source.cover_image_url] : [])}
                authorCover={<DemoCover source={source} />}
                active={active === "Ask AI"}
                title={source?.title || demo.title}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function BookSource({ source, settings }: { source?: DemoSource | null; settings: AppearanceSettings }) {
  return (
    <div className={styles.interview}>
      <DemoCover source={source} />
      <div>
        <p className={styles.interviewTitle}>{source?.title || demo.title}</p>
        <p className={styles.interviewCredit}>{demo.credit}</p>
        <div className={styles.readerActions}>
          <span className="rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs text-muted-foreground">Book</span>
          <ReaderAppearanceMenu surface="demo" settings={settings} />
        </div>
      </div>
    </div>
  );
}

function DemoCover({ source }: { source?: DemoSource | null }) {
  const fallback = <Book size={18} aria-hidden="true" />;
  return (
    <span className={styles.miniature}>
      {source?.cover_image_url ? (
        <ResilientImage src={source.cover_image_url} alt="" fill sizes="64px"
          surface="content-card" fallback={fallback} />
      ) : fallback}
    </span>
  );
}
