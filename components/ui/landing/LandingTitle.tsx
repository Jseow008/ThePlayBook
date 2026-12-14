"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppearanceSettings } from "@/components/reader/ReaderAppearanceMenu";
import dynamic from "next/dynamic";
import { BookOpen, ChevronDown } from "lucide-react";
import type { ContentItem } from "@/types/database";
import type { SegmentFull } from "@/types/domain";
import { TitleInfo } from "./LandingContentCard";
import styles from "./LandingPage.module.css";

const LandingReader = dynamic(() => import("./LandingReader"), {
  loading: () => <p role="status" className={styles.waiting}>Opening reader…</p>,
});

export type TitleSummary = {
  takeaways: string[];
  sections: SegmentFull[];
  audio: string | null;
};

export class ReadingPlace {
  section = "";
  seconds = 0;
  scroll = 0;

  jump(section: string) {
    this.section = section;
    this.scroll = 0;
  }

  saveTime(seconds: number) { this.seconds = seconds; }
  saveScroll(scroll: number) { this.scroll = scroll; }
}

interface TitleProps {
  item: ContentItem;
  reading: boolean;
  onRead: () => void;
  place: ReadingPlace;
  settings: AppearanceSettings;
}

export function LandingTitle({ item, reading, onRead, place, settings }: TitleProps) {
  const [summary, setSummary] = useState<TitleSummary | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const listPosition = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/landing/summary/" + encodeURIComponent(item.id), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Summary unavailable");
        const data: TitleSummary = await response.json();
        if (!data.sections?.length) throw new Error("No sections");
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [item.id]);

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = listPosition.current;
  }, [expanded, reading]);

  function togglePoints() {
    const panel = list.current;
    // Keep the second point in view when it extends below the fold on phones.
    if (panel) {
      const second = panel.children[1] as HTMLElement;
      listPosition.current = expanded ? 0 : Math.min(
        panel.scrollTop + panel.clientHeight - 32,
        second.offsetTop + second.offsetHeight
      );
    }
    setExpanded(!expanded);
  }

  if (failed) return (
    <div className={styles.waiting} role="alert">
      <p>We couldn’t load this summary here.</p>
      <a className={styles.primary} href={`/preview/${item.id}`}>Open full preview</a>
    </div>
  );
  if (!summary) return <p className={styles.waiting} role="status">Loading {item.title}…</p>;
  if (reading) return <LandingReader item={item} summary={summary} place={place} settings={settings} />;

  const points = summary.takeaways;
  const count = summary.sections.length;
  return (
    <div className={styles.preview} role="group" aria-label="Summary preview">
      <div className={styles.previewLead}>
        <div className={styles.previewDetails}>
          <TitleInfo item={item} sectionCount={count} hasAudio={!!summary.audio} />
        </div>
        <button type="button" className={styles.primary} onClick={() => {
          listPosition.current = list.current?.scrollTop ?? 0;
          onRead();
        }}><BookOpen size={18} />Read Summary</button>
      </div>
      <div className={styles.points}>
        <h3>{points.length ? "Key takeaways" : "Sections"}</h3>
        <ol ref={list} id="discovery-points" tabIndex={0}>
          {(points.length ? points.slice(0, expanded ? points.length : 2) :
            summary.sections.map((section, i) => section.title || `Section ${i + 1}`))
            .map((point, i) => <li key={i}><span aria-hidden="true">{i + 1}</span>{point}</li>)}
        </ol>
        {points.length > 2 && (
          <button type="button" aria-expanded={expanded} aria-controls="discovery-points" onClick={togglePoints}>
            {expanded ? "Show fewer takeaways" : `Show all ${points.length} takeaways`}
            <ChevronDown size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
