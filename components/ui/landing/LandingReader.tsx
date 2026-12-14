"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { AudioPlayer, type AudioControls } from "@/components/reader/AudioPlayer";
import { ReaderAppearanceMenu, type AppearanceSettings } from "@/components/reader/ReaderAppearanceMenu";
import { findSegmentIdForPlaybackTime } from "@/lib/reader-audio-sync";
import type { ContentItem } from "@/types/database";
import { TitleInfo } from "./LandingContentCard";
import type { ReadingPlace, TitleSummary } from "./LandingTitle";
import styles from "./LandingPage.module.css";

const number = (index: number) => String(index + 1).padStart(2, "0");

export default function LandingReader({ item, summary, place, settings }: {
  item: ContentItem; summary: TitleSummary; place: ReadingPlace; settings: AppearanceSettings;
}) {
  const { sections, audio } = summary;
  const [index, setIndex] = useState(() => Math.max(0, sections.findIndex(s => s.id === place.section)));
  const { fontSize, fontFamily, readerTheme, lineHeight } = settings;
  const [resume] = useState(() => place.seconds);
  const player = useRef<AudioControls>(null);
  const body = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLDivElement>(null);
  const current = sections[index];

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = place.scroll;
    const menu = nav.current;
    const row = menu?.children[index] as HTMLElement | undefined;
    if (menu && row) menu.scrollTop = row.offsetTop - (menu.clientHeight - row.offsetHeight) / 2;
  }, [index, place]);

  useLayoutEffect(() => {
    const pane = body.current;
    if (!pane) return;
    const updateFade = () => {
      pane.toggleAttribute("data-more", pane.scrollHeight - pane.scrollTop > pane.clientHeight + 1);
    };
    const observer = new ResizeObserver(updateFade);
    observer.observe(pane);
    for (const child of pane.children) observer.observe(child);
    pane.addEventListener("scroll", updateFade, { passive: true });
    updateFade();
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", updateFade);
    };
  }, []);

  const show = useCallback((next: number) => {
    if (next < 0 || next === index) return;
    place.jump(sections[next].id);
    setIndex(next);
  }, [index, place, sections]);

  function choose(next: number) {
    show(next);
    const time = sections[next].start_time_sec;
    if (time != null) {
      place.saveTime(time);
      player.current?.seek(time);
    }
  }

  const follow = useCallback((seconds: number) => {
    place.saveTime(seconds);
    const id = findSegmentIdForPlaybackTime(sections, seconds);
    if (id) show(sections.findIndex(s => s.id === id));
  }, [place, sections, show]);

  return (
    <div className={`${styles.sampleReader} reader-${readerTheme}`} role="group" aria-label="Summary reader">
      <div className={styles.sampleSidebar}>
        <TitleInfo item={item} sectionCount={sections.length} hasAudio={!!audio} compact />
        <h3>Sections</h3>
        <div ref={nav} className={styles.sectionList}>
          {sections.map((section, i) => (
            <button type="button" key={section.id} aria-current={i === index ? "step" : undefined} onClick={() => choose(i)}>
              <span>{number(i)}</span> {section.title || `Section ${i + 1}`}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.readPane}>
        <div className={styles.readTools}>
          <span>{number(index)}　/　{sections.length}</span>
          <select aria-label="Jump to section" value={index} onChange={e => choose(Number(e.target.value))}>
            {sections.map((s, i) => <option key={s.id} value={i}>{number(i)} · {s.title || `Section ${i + 1}`}</option>)}
          </select>
          <ReaderAppearanceMenu surface="demo" settings={settings} />
        </div>
        <div className={styles.sectionText} ref={body} tabIndex={0} onScroll={e => { place.saveScroll(e.currentTarget.scrollTop); }}>
          <h3 aria-live="polite">{current.title || `Section ${index + 1}`}</h3>
          <div className={`reader-size-${fontSize} reader-font-${fontFamily} reader-spacing-${lineHeight}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} skipHtml>{current.markdown_body}</ReactMarkdown>
          </div>
        </div>
        {audio && <AudioPlayer inlineControls={player} src={audio} initialTimeSec={resume}
          mediaTitle={item.title} mediaAuthor={item.author} mediaArtworkUrl={item.cover_image_url}
          readerTheme={readerTheme} onTimeChange={follow} />}
      </div>
    </div>
  );
}
