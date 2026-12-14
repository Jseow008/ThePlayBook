"use client";

import { useEffect, useRef, useState, useLayoutEffect } from "react";
import type { FontFamily, FontSize, LineHeight, ReaderTheme } from "@/hooks/useReaderSettings";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import type { ContentItem } from "@/types/database";
import { openingTitles } from "@/lib/landing-selection";
import { LandingTitle, ReadingPlace } from "./LandingTitle";
import { useShelf } from "./useShelf";
import { LandingContentCard } from "./LandingContentCard";
import styles from "./LandingPage.module.css";

const RECENT = "Recently Added";

type Category = { category: string; count: number; rawValues: string[] };

// Keep the lead pick and vary the opening run where the supplied catalogue permits it.
function variedPicks(items: ContentItem[]) {
  const host = (credit: string | null) => credit?.split(/\s+with\s+/i)[0]?.trim();
  const remaining = [...new Map(items.map(item => [item.id, item])).values()];
  const picks: ContentItem[] = [];
  for (const id of openingTitles) {
    const index = remaining.findIndex(item => item.id === id);
    if (index >= 0) picks.push(...remaining.splice(index, 1));
  }
  const topics = new Set(picks.map(item => item.category));
  while (remaining.length) {
    const previous = picks.at(-1);
    const score = (item: ContentItem) => {
      if (!previous) return 0;
      return (item.type !== previous.type ? 4 : 0)
        + (item.author && host(item.author) !== host(previous.author) ? 2 : 0)
        + (item.category && !topics.has(item.category) ? 1 : 0);
    };
    const index = remaining.reduce((best, item, i) =>
      score(item) > score(remaining[best]) ? i : best, 0);
    const [next] = remaining.splice(index, 1);
    picks.push(next);
    if (next.category) topics.add(next.category);
  }
  return picks;
}

function Shelf({ items, preview }: { items: ContentItem[]; preview: (item: ContentItem, link: HTMLAnchorElement) => void }) {
  const { row, edges, move } = useShelf();

  return (
    <div className={styles.shelf}>
      <div className={styles.row} ref={row} data-testid="featured-reads-carousel"
        id="landing-titles" role="group" aria-label="Featured reads">
        {items.map(item => <LandingContentCard item={item} key={item.id} onPreview={link => preview(item, link)} />)}
      </div>
      {!(edges.start && edges.end) && (
        <div className={styles.controls}>
          <button type="button" aria-label="Previous titles" aria-controls="landing-titles"
            disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} /></button>
          <button type="button" aria-label="Next titles" aria-controls="landing-titles"
            disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} /></button>
        </div>
      )}
    </div>
  );
}

interface DiscoveryProps {
  items: ContentItem[];
  categories: Category[];
  totalContentCount: number;
  recentCount?: number | null;
}

// Keep the cue on the original shelf only, even when filtering remounts Shelf.
function usePreviewCue() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const catalogue = root.current;
    const row = catalogue?.querySelector<HTMLDivElement>("#landing-titles");
    const card = row?.firstElementChild;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!catalogue || !row || !card || motion.matches || typeof IntersectionObserver === "undefined") return;

    const controller = new AbortController();
    const { signal } = controller;
    let visible = false;
    let hovering = false;
    let focused = false;
    const update = () => {
      if (signal.aborted) return;
      const playing = visible && !document.hidden && !hovering && !focused;
      if (playing || card.hasAttribute("data-preview-cue")) {
        card.setAttribute("data-preview-cue", playing ? "running" : "paused");
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: 0.5 });

    const stop = () => {
      controller.abort();
      observer.disconnect();
      card.removeAttribute("data-preview-cue");
    };
    catalogue.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("button, a")) stop();
    }, { signal });
    catalogue.addEventListener("change", stop, { signal });
    row.addEventListener("scroll", stop, { passive: true, signal });
    document.addEventListener("visibilitychange", update, { signal });
    catalogue.addEventListener("focusin", () => { focused = true; update(); }, { signal });
    catalogue.addEventListener("focusout", () => { focused = false; update(); }, { signal });
    // Scrolling can move a card under a stationary pointer and fire pointerover.
    row.addEventListener("pointermove", event => {
      if (!hovering && event.pointerType === "mouse" && (event.movementX || event.movementY)) {
        hovering = true;
        update();
      }
    }, { passive: true, signal });
    row.addEventListener("pointerleave", () => { hovering = false; update(); }, { signal });
    card.addEventListener("animationend", event => {
      if (event.target === card) stop();
    }, { signal });
    motion.addEventListener("change", stop, { signal });
    observer.observe(card);
    return stop;
  }, []);

  return root;
}

export function LandingDiscovery({ items, categories, totalContentCount, recentCount }: DiscoveryProps) {
  const catalogue = usePreviewCue();
  const [selected, setSelected] = useState<ContentItem | null>(null);
  const [fontSize, setFontSize] = useState<FontSize>("medium");
  const [fontFamily, setFontFamily] = useState<FontFamily>("serif");
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("dark");
  const [lineHeight, setLineHeight] = useState<LineHeight>("default");
  const settings = { fontSize, setFontSize, fontFamily, setFontFamily, readerTheme, setReaderTheme, lineHeight, setLineHeight };
  const [reading, setReading] = useState(false);
  const places = useRef(new Map<string, ReadingPlace>());
  const [place, setPlace] = useState<ReadingPlace | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLDivElement>(null);

  function preview(item: ContentItem, link: HTMLAnchorElement) {
    trigger.current = link;
    const position = places.current.get(item.id) ?? new ReadingPlace();
    places.current.set(item.id, position);
    setPlace(position);
    setSelected(item);
  }

  useLayoutEffect(() => {
    if (!selected && !trigger.current) return;
    const focus = selected ? back.current : trigger.current;
    focus?.focus({ preventScroll: true });
    if (!selected) trigger.current = null;
    const top = heading.current?.getBoundingClientRect().top;
    if (top != null && (top < 64 || top > window.innerHeight / 3)) {
      heading.current?.scrollIntoView?.({ block: "start" });
    }
  }, [selected, reading]);

  const [active, setActive] = useState("");
  const [results, setResults] = useState<ContentItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cache = useRef(new Map<string, ContentItem[]>());
  const request = useRef(0);
  const topics = categories.filter(topic => topic.count >= 8).slice(0, 5);
  const topic = active !== "" && active !== RECENT;
  const destination = topic ? `/search?category=${encodeURIComponent(active)}` : "/browse";

  async function select(category: string) {
    if (active === category) return;
    const id = ++request.current;
    setActive(category);
    setError("");
    const cached = cache.current.get(category);
    if (!category || cached) {
      setResults(cached ?? null);
      setBusy(false);
      return;
    }

    const recent = category === RECENT;
    const params = new URLSearchParams(recent ? { period: "7d" } : { category });
    topics.find(topic => topic.category === category)?.rawValues.forEach(v => params.append("value", v));
    setBusy(true);
    try {
      const response = await fetch(`/api/landing/category-content?${params}`);
      if (!response.ok) throw new Error("Topic unavailable");
      const payload = await response.json();
      if (request.current !== id) return;
      if (Array.isArray(payload.items) && payload.items.length) {
        cache.current.set(category, payload.items);
        setResults(payload.items);
        return;
      }
      setError(recent ? "No recent titles available. Showing all topics." : "This topic has no titles yet. Showing all topics.");
    } catch {
      if (request.current !== id) return;
      setError(recent ? "Couldn’t load recent titles. Showing all topics." : "Couldn’t load this topic. Showing all topics.");
    } finally {
      if (request.current === id) setBusy(false);
    }
    setActive("");
    setResults(null);
  }

  return (
    <div ref={catalogue}>
      <div ref={heading} className={styles.libraryHeading}>
        <div>
          <h2>{totalContentCount >= 200 ? <>Hundreds of summaries. <em>And counting.</em></> : "From the library"}</h2>
          {recentCount != null && recentCount > 0 && (
            <p className={styles.freshness}>
              <strong>{recentCount}</strong> added in the last 7 days
            </p>
          )}
        </div>
        {selected ? (
          <button type="button" ref={back} onClick={() => reading ? setReading(false) : setSelected(null)}>
            <ArrowLeft size={16} />{reading ? "Back to preview" : "All titles"}
          </button>
        ) : (
        <Link prefetch={false} href={destination} aria-label={topic ? `Browse ${active}` : "Browse all"}>
          {topic ? "View topic" : "Browse all"} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        )}
      </div>
      <div className={styles.discoveryStage}>
        <div className={styles.browseStage} inert={!!selected} aria-hidden={!!selected}>
          <div className={styles.filters}>
            <select aria-label="Explore library topics" value={active} onChange={e => void select(e.target.value)}>
              <option value="">All topics</option>
              {recentCount !== 0 && <option>{RECENT}</option>}
              {topics.map(t => <option key={t.category}>{t.category}</option>)}
            </select>
            <div role="group" aria-label="Filter by topic">
              <button type="button" aria-pressed={!active} onClick={() => void select("")}>All</button>
              {recentCount !== 0 && (
                <button type="button" aria-pressed={active === RECENT} onClick={() => void select(RECENT)}>{RECENT}</button>
              )}
              {topics.map(({ category, count }) => (
                <button key={category} type="button" aria-pressed={active === category}
                  aria-label={`${category}, ${count} reads`} onClick={() => void select(category)}>
                  {category}
                </button>
              ))}
            </div>
          </div>
          <div aria-busy={busy} inert={busy}>
            <Shelf preview={preview} key={results ? active : "all"} items={results ?? variedPicks(items)} />
          </div>
          <p role="status" className={error ? styles.status : "sr-only"}>
            {busy ? `Loading ${active}…` : error || (active ? `${results?.length} titles in ${active}` : "Showing all topics")}
          </p>
        </div>
      {selected && place && (
        <div className={styles.titleStage}>
          <LandingTitle settings={settings} item={selected} reading={reading} onRead={() => setReading(true)} place={place} />
        </div>
      )}
      </div>
    </div>
  );
}
